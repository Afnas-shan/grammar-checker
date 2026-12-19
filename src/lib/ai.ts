/**
 * Server-side helper for calling an OpenAI-compatible chat completions API.
 *
 * Bring-your-own-key: the site owner provides NO API key. Each visitor
 * enters their own key in Settings; it is stored in their browser and sent
 * to these API routes per-request in headers:
 *   x-ai-api-key   (required)
 *   x-ai-base-url  (default https://api.openai.com/v1)
 *   x-ai-model     (default gpt-4o-mini)
 * The server forwards the key to the provider and never stores or logs it.
 *
 * This file must only be imported from API routes (server code).
 */

export class AiError extends Error {
  status: number;
  /** Upstream provider HTTP status, when the error came from a provider. */
  providerStatus?: number;
  /** True for transient failures worth one automatic retry (502/503). */
  retryable: boolean;
  constructor(
    message: string,
    status: number,
    options?: { providerStatus?: number; retryable?: boolean },
  ) {
    super(message);
    this.status = status;
    this.providerStatus = options?.providerStatus;
    this.retryable = options?.retryable ?? false;
  }
}

export interface AiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local")) return true;
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
    // IPv6 loopback / link-local / unique-local (rough check)
    if (host.includes(":")) return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
  }
  return false;
}

function validateBaseUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AiError(
      "The API base URL in Settings is not a valid URL. Example: https://api.openai.com/v1",
      400,
    );
  }
  const isLocalDev =
    process.env.NODE_ENV !== "production" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (url.protocol !== "https:" && !isLocalDev) {
    throw new AiError(
      "The API base URL must start with https:// for safety.",
      400,
    );
  }
  if (!isLocalDev && isPrivateHost(url.hostname)) {
    throw new AiError(
      "That API base URL is not allowed. Use your provider's public https URL.",
      400,
    );
  }
  if (url.username || url.password) {
    throw new AiError("The API base URL must not contain a username or password.", 400);
  }
  return url.toString().replace(/\/+$/, "");
}

/** Read the visitor's own AI settings from request headers. */
export function configFromRequest(request: Request): AiConfig {
  const apiKey = request.headers.get("x-ai-api-key")?.trim() ?? "";
  if (!apiKey) {
    throw new AiError(
      "Add your AI API key first: open Settings, paste your key, and tap Save. The site owner does not provide a key — each person uses their own.",
      400,
    );
  }
  if (apiKey.length > 300) {
    throw new AiError("That API key looks too long. Check it in Settings.", 400);
  }
  const baseUrlRaw =
    request.headers.get("x-ai-base-url")?.trim() || DEFAULT_BASE_URL;
  const model = (request.headers.get("x-ai-model")?.trim() || DEFAULT_MODEL).slice(0, 120);
  if (/\s/.test(model)) {
    throw new AiError("The model name in Settings must not contain spaces.", 400);
  }
  return { apiKey, baseUrl: validateBaseUrl(baseUrlRaw), model };
}

function extractJson(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new AiError(
      "The AI returned an answer we could not read. Please try again.",
      502,
    );
  }
}

type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail: "high" | "auto" } };

interface ChatMessage {
  role: "system" | "user";
  content: string | ChatContentPart[];
}

async function providerFetch(
  config: AiConfig,
  path: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    return await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      // Not auto-retried: a second 60s wait could hit the function limit.
      throw new AiError(
        "The AI took too long to answer. Please try again — a smaller photo or a faster model in Settings may help.",
        504,
      );
    }
    throw new AiError(
      "Could not reach the AI provider. Check the base URL in Settings and your internet connection.",
      502,
      { retryable: true },
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Clean a provider error detail for showing to the visitor: strip anything
 * that looks like a key/token, drop control characters, keep it short, and
 * drop generic filler ("Provider returned error") that adds no information.
 */
function sanitiseProviderDetail(raw: string): string {
  const cleaned = raw
    .replace(/Bearer\s+\S+/gi, "Bearer …")
    .replace(/\b(?:sk|gsk)[-_][A-Za-z0-9_-]{8,}\b/g, "…")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "…")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  if (
    !cleaned ||
    /^(provider returned error|internal server error|service unavailable|bad gateway|error)$/i.test(
      cleaned,
    )
  ) {
    return "";
  }
  return cleaned;
}

function isFreeOpenRouterModel(config: AiConfig): boolean {
  return (
    config.baseUrl.includes("openrouter.ai") &&
    (config.model === "openrouter/free" || config.model.endsWith(":free"))
  );
}

const VISION_MODEL_ADVICE =
  "For handwriting, Gemini FREE in Settings works best, or OpenAI GPT-5.5.";

async function throwForProviderError(
  response: Response,
  config?: AiConfig,
  context: "general" | "vision" = "general",
): Promise<never> {
  let detail = "";
  try {
    const data = (await response.clone().json()) as {
      error?: { message?: string } | string;
      message?: string;
    };
    const raw =
      typeof data.error === "string"
        ? data.error
        : (data.error?.message ?? data.message ?? "");
    detail = sanitiseProviderDetail(raw);
  } catch {
    /* ignore */
  }
  const status = response.status;
  const suffix = detail ? ` (${detail})` : "";
  const vision = context === "vision";
  const freeRouter = config ? isFreeOpenRouterModel(config) : false;

  if (status === 401 || status === 403) {
    throw new AiError(
      "Your API key was rejected. Open Settings and check the key is correct, active, and for this provider — each provider needs its own key.",
      502,
      { providerStatus: status },
    );
  }
  if (status === 402) {
    throw new AiError(
      vision
        ? `This model needs paid credit, and your account has none left. Pick a free model in Settings — ${VISION_MODEL_ADVICE}`
        : "This model needs paid credit, and your account has none left. Pick a free model in Settings, or add credit with your provider.",
      502,
      { providerStatus: status },
    );
  }
  if (status === 404) {
    throw new AiError(
      "That model was not found. Open Settings, load the model list, and pick a model your account can use.",
      502,
      { providerStatus: status },
    );
  }
  if (status === 413) {
    throw new AiError(
      vision
        ? "That photo is too large for this model. Select only the part you want to copy, or use Gemini FREE in Settings."
        : "That request was too large for this model. Try shorter text.",
      502,
      { providerStatus: status },
    );
  }
  if (status === 429) {
    throw new AiError(
      vision
        ? `The model's free limit was reached for now. Wait a little and tap Scan text again, or switch to Gemini FREE in Settings — best for handwriting.${suffix}`
        : `Your AI provider rate limit was reached. Wait a little and try again, or check your provider account.${suffix}`,
      429,
      { providerStatus: status },
    );
  }
  if (status === 400) {
    const cannotSee =
      /image|vision|multimodal|modalit|content.{0,30}(type|part)|unsupported/i.test(
        detail,
      );
    throw new AiError(
      vision && cannotSee
        ? `Your chosen model cannot read images. ${VISION_MODEL_ADVICE} Printed / Screenshot scan stays free without a key.`
        : vision
          ? `The model could not accept this image. Try selecting only the part you want, or use another vision model. ${VISION_MODEL_ADVICE}${suffix}`
          : `The AI provider rejected this request. Check the model name in Settings, then try again.${suffix}`,
      502,
      { providerStatus: status },
    );
  }
  if (status >= 500) {
    throw new AiError(
      vision
        ? freeRouter
          ? `The free OpenRouter model is busy or cannot read handwriting right now. Tap Scan text to try again — a different free model may answer. ${VISION_MODEL_ADVICE} (Provider error ${status})${suffix}`
          : `The AI model is busy or could not read this image right now. Tap Scan text to try again. ${VISION_MODEL_ADVICE} (Provider error ${status})${suffix}`
        : `The AI model is busy right now. Please try again in a moment. (Provider error ${status})${suffix}`,
      502,
      { providerStatus: status, retryable: status === 502 || status === 503 },
    );
  }
  throw new AiError(
    `The AI provider could not complete this request. Please try again. (Provider error ${status})${suffix}`,
    502,
    { providerStatus: status },
  );
}

/**
 * "Think less" switch for fast tasks like email writing. Only sent where
 * support is known: Gemini's OpenAI-compatible layer maps
 * reasoning_effort to its thinking level, Groq documents it for
 * GPT-OSS/Qwen reasoning models, and OpenAI reasoning models
 * (GPT-5 family, o-series) accept it. Unknown providers/models get
 * nothing, so a custom endpoint is never broken by an unknown field.
 * No max_tokens cap is set anywhere: on reasoning models the cap
 * includes thinking tokens and could truncate the visible answer.
 */
function fastReasoning(config: AiConfig): { reasoning_effort: "low" } | object {
  const host = config.baseUrl.toLowerCase();
  const model = config.model.toLowerCase();
  if (host.includes("generativelanguage.googleapis.com")) {
    return { reasoning_effort: "low" };
  }
  if (
    host.includes("api.groq.com") &&
    (model.includes("gpt-oss") || model.includes("qwen"))
  ) {
    return { reasoning_effort: "low" };
  }
  if (
    host.includes("api.openai.com") &&
    /^(gpt-5|o1|o3|o4)/.test(model.replace(/^openai\//, ""))
  ) {
    return { reasoning_effort: "low" };
  }
  return {};
}

async function callProvider(
  config: AiConfig,
  messages: ChatMessage[],
  useJsonMode: boolean,
  temperature = 0.3,
  context: "general" | "vision" = "general",
  options?: { fast?: boolean },
): Promise<string> {
  const isGemini = config.baseUrl.includes("generativelanguage.googleapis.com");
  const response = await providerFetch(config, "/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model: config.model,
      messages,
      // Newer Gemini models ignore/warn on temperature; Groq accepts it
      // (converting 0), OpenAI/OpenRouter accept it as-is.
      ...(isGemini ? {} : { temperature }),
      ...(options?.fast ? fastReasoning(config) : {}),
      ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (!response.ok) {
    // Some providers/models do not support JSON mode; retry without it.
    if (useJsonMode && response.status === 400) {
      const clone = response.clone();
      let detail = "";
      try {
        const data = (await clone.json()) as { error?: { message?: string } };
        detail = data.error?.message ?? "";
      } catch {
        /* ignore */
      }
      if (/response_format|json(_object| mode)?|structured/i.test(detail)) {
        throw new AiError("__RETRY_WITHOUT_JSON_MODE__", 400);
      }
    }
    await throwForProviderError(response, config, context);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  };
  const rawContent = data.choices?.[0]?.message?.content;
  const content =
    typeof rawContent === "string"
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent
            .map((part) => (typeof part?.text === "string" ? part.text : ""))
            .join("")
        : "";
  if (!content) {
    throw new AiError(
      context === "vision"
        ? `The AI model returned no text for this image. Tap Scan text to try again. ${VISION_MODEL_ADVICE}`
        : "The AI returned an empty answer. Please try again.",
      502,
      { retryable: true },
    );
  }
  return content;
}

/** Ask the model for a JSON object and return it parsed (unvalidated). */
export async function askForJson(
  config: AiConfig,
  systemPrompt: string,
  userPrompt: string,
  options?: { fast?: boolean },
): Promise<Record<string, unknown>> {
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
  let raw: string;
  try {
    raw = await callProvider(config, messages, true, 0.3, "general", options);
  } catch (err) {
    if (err instanceof AiError && err.message === "__RETRY_WITHOUT_JSON_MODE__") {
      raw = await callProvider(config, messages, false, 0.3, "general", options);
    } else {
      throw err;
    }
  }
  const parsed = extractJson(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new AiError(
      "The AI returned an answer we could not read. Please try again.",
      502,
    );
  }
  return parsed as Record<string, unknown>;
}

/** Ask the model for plain text (non-streaming). Used as a fallback. */
export async function askText(
  config: AiConfig,
  systemPrompt: string,
  userPrompt: string,
  options?: { fast?: boolean },
): Promise<string> {
  return callProvider(
    config,
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    false,
    0.3,
    "general",
    options,
  );
}

/**
 * Stream a chat completion as text deltas (OpenAI-style SSE). Used by
 * the email writer so the email appears while it is being written.
 * Throws AiError with the usual friendly mapping; callers may fall back
 * to the non-streaming path if it fails before any delta arrives.
 * Reasoning/thinking deltas are ignored — only visible content is yielded.
 */
export async function* streamChatText(
  config: AiConfig,
  systemPrompt: string,
  userPrompt: string,
  options?: { signal?: AbortSignal; fast?: boolean },
): AsyncGenerator<string> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 60_000);
  const onExternalAbort = () => controller.abort();
  if (options?.signal) {
    if (options.signal.aborted) controller.abort();
    else
      options.signal.addEventListener("abort", onExternalAbort, {
        once: true,
      });
  }
  const isGemini = config.baseUrl.includes("generativelanguage.googleapis.com");
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        stream: true,
        ...(isGemini ? {} : { temperature: 0.3 }),
        ...(options?.fast ? fastReasoning(config) : {}),
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeout);
    options?.signal?.removeEventListener("abort", onExternalAbort);
    if (options?.signal?.aborted) {
      throw new AiError("__ABORTED__", 499);
    }
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      throw new AiError(
        "The AI took too long to answer. Please try again — a faster model in Settings may help.",
        504,
      );
    }
    throw new AiError(
      "Could not reach the AI provider. Check the base URL in Settings and your internet connection.",
      502,
      { retryable: true },
    );
  }

  try {
    if (!response.ok) {
      await throwForProviderError(response, config);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.body || contentType.includes("application/json")) {
      // Provider ignored stream:true and answered in one piece.
      const data = (await response.json().catch(() => null)) as {
        choices?: Array<{
          message?: {
            content?: string | Array<{ type?: string; text?: string }>;
          };
        }>;
      } | null;
      const rawContent = data?.choices?.[0]?.message?.content;
      const content =
        typeof rawContent === "string"
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent
                .map((part) =>
                  typeof part?.text === "string" ? part.text : "",
                )
                .join("")
            : "";
      if (content) yield content;
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          let chunk: {
            choices?: Array<{
              delta?: {
                content?: string | Array<{ type?: string; text?: string }>;
              };
            }>;
            error?: { message?: string; code?: number } | string;
          };
          try {
            chunk = JSON.parse(payload);
          } catch {
            continue; // keep-alive / partial noise; next line may parse
          }
          if (chunk.error) {
            const message =
              typeof chunk.error === "string"
                ? chunk.error
                : (chunk.error.message ?? "");
            throw new AiError(
              `The AI model is busy right now. Please try again in a moment.${message ? ` (${sanitiseProviderDetail(message)})` : ""}`,
              502,
              { retryable: true },
            );
          }
          const delta = chunk.choices?.[0]?.delta?.content;
          const text =
            typeof delta === "string"
              ? delta
              : Array.isArray(delta)
                ? delta
                    .map((part) =>
                      typeof part?.text === "string" ? part.text : "",
                    )
                    .join("")
                : "";
          if (text) yield text;
        }
      }
    } catch (err) {
      if (options?.signal?.aborted) throw new AiError("__ABORTED__", 499);
      if (timedOut) {
        throw new AiError(
          "The AI took too long to answer. Please try again — a faster model in Settings may help.",
          504,
        );
      }
      throw err;
    } finally {
      try {
        await reader.cancel();
      } catch {
        /* already closed */
      }
    }
  } finally {
    clearTimeout(timeout);
    options?.signal?.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Ask a vision-capable model to read an image and return plain text.
 * Used only for Handwriting scan. The image is forwarded to the visitor's
 * own provider and is never stored or logged here.
 */
export async function askVisionText(
  config: AiConfig,
  systemPrompt: string,
  userPrompt: string,
  imageDataUrl: string,
): Promise<string> {
  const messagesFor = (detail: "high" | "auto"): ChatMessage[] => [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        { type: "text", text: userPrompt },
        {
          type: "image_url",
          image_url: { url: imageDataUrl, detail },
        },
      ],
    },
  ];
  try {
    return await callProvider(config, messagesFor("high"), false, 0, "vision");
  } catch (err) {
    // One automatic retry for transient provider failures (busy free
    // models especially): a lighter "auto" detail request often gets
    // through, and a router like openrouter/free may pick a different
    // model the second time. Never retry key/credit/model errors, and
    // never retry a 60s timeout — that would risk the function limit.
    const transient =
      err instanceof AiError &&
      err.retryable &&
      (err.providerStatus === 502 ||
        err.providerStatus === 503 ||
        err.providerStatus === undefined);
    if (!transient) throw err;
    await new Promise((resolve) => setTimeout(resolve, 800));
    return callProvider(config, messagesFor("auto"), false, 0, "vision");
  }
}

/** Test the visitor's key against the provider's /models endpoint. */
export async function testConnection(
  config: AiConfig,
): Promise<{ ok: true; message: string }> {
  const response = await providerFetch(config, "/models", { method: "GET" });
  if (!response.ok) {
    await throwForProviderError(response, config);
  }
  let modelNote = "";
  try {
    const data = (await response.json()) as {
      data?: Array<{ id?: string }>;
    };
    if (Array.isArray(data.data) && data.data.length > 0) {
      const found = data.data.some(
        (m) =>
          typeof m.id === "string" &&
          m.id.replace(/^models\//, "") === config.model,
      );
      modelNote = found
        ? ` Model "${config.model}" is available.`
        : ` Note: model "${config.model}" was not in the provider's model list — check the model name if checks fail.`;
    }
  } catch {
    /* a non-JSON success still means the key was accepted */
  }
  return { ok: true, message: `Connection works. Your key was accepted.${modelNote}` };
}

export interface ProviderModel {
  id: string;
  name: string;
  free: boolean;
  contextLength: number | null;
}

function isZeroPrice(value: unknown): boolean {
  if (typeof value === "number") return value === 0;
  if (typeof value === "string") return Number(value) === 0 && value.trim() !== "";
  return false;
}

/** List models the visitor's key can use, from the provider's /models endpoint. */
export async function listModels(
  config: AiConfig,
): Promise<{ models: ProviderModel[] }> {
  const response = await providerFetch(config, "/models", { method: "GET" });
  if (!response.ok) {
    await throwForProviderError(response, config);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new AiError(
      "The AI provider did not return a model list. You can type the model name manually instead.",
      502,
    );
  }
  const rawList = Array.isArray(data)
    ? data
    : Array.isArray((data as { data?: unknown })?.data)
      ? ((data as { data: unknown[] }).data)
      : Array.isArray((data as { models?: unknown })?.models)
        ? ((data as { models: unknown[] }).models)
        : null;
  if (!rawList) {
    throw new AiError(
      "The AI provider did not return a model list. You can type the model name manually instead.",
      502,
    );
  }
  const seen = new Set<string>();
  const models: ProviderModel[] = [];
  for (const entry of rawList.slice(0, 1000)) {
    if (typeof entry !== "object" || entry === null) continue;
    const m = entry as Record<string, unknown>;
    // Gemini's OpenAI-compatible list prefixes ids with "models/"; the
    // chat endpoint expects the bare name, so strip the prefix.
    const id =
      typeof m.id === "string"
        ? m.id.trim().replace(/^models\//, "").slice(0, 200)
        : "";
    if (!id || seen.has(id) || /\s/.test(id)) continue;
    seen.add(id);
    const pricing =
      typeof m.pricing === "object" && m.pricing !== null
        ? (m.pricing as Record<string, unknown>)
        : null;
    const free =
      id.endsWith(":free") ||
      (pricing !== null &&
        isZeroPrice(pricing.prompt) &&
        isZeroPrice(pricing.completion));
    const contextRaw = m.context_length ?? m.contextLength;
    const contextLength =
      typeof contextRaw === "number" && Number.isFinite(contextRaw) && contextRaw > 0
        ? Math.floor(contextRaw)
        : null;
    models.push({
      id,
      name:
        typeof m.displayName === "string" && m.displayName.trim()
          ? m.displayName.trim().slice(0, 200)
          : typeof m.name === "string" &&
              m.name.trim() &&
              !m.name.startsWith("models/")
            ? m.name.trim().slice(0, 200)
            : id,
      free,
      contextLength,
    });
  }
  if (models.length === 0) {
    throw new AiError(
      "No models were returned for this key. Check the key and base URL, or type the model name manually.",
      502,
    );
  }
  models.sort((a, b) => a.id.localeCompare(b.id));
  return { models };
}

/* Small validation helpers used by the API routes. */

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asStringArray(value: unknown, max = 10): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .slice(0, max);
}

export function asScore(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(100, Math.max(0, n)));
}

export function errorResponse(err: unknown): Response {
  if (err instanceof AiError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error("Unexpected API error:", err);
  return Response.json(
    { error: "Something went wrong. Please try again." },
    { status: 500 },
  );
}

export async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new Error("not an object");
    }
    return body as Record<string, unknown>;
  } catch {
    throw new AiError("Invalid request. Please refresh the page and try again.", 400);
  }
}
