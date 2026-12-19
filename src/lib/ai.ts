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
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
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
  | { type: "image_url"; image_url: { url: string; detail: "high" } };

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
      throw new AiError("The AI took too long to answer. Please try again.", 504);
    }
    throw new AiError(
      "Could not reach the AI provider. Check the base URL in Settings and your internet connection.",
      502,
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function throwForProviderError(response: Response): Promise<never> {
  let detail = "";
  try {
    const data = (await response.json()) as { error?: { message?: string } };
    detail = data.error?.message?.slice(0, 200) ?? "";
  } catch {
    /* ignore */
  }
  if (response.status === 401 || response.status === 403) {
    throw new AiError(
      "The AI provider rejected your API key. Check the key in Settings is correct and active.",
      502,
    );
  }
  if (response.status === 404) {
    throw new AiError(
      "The AI provider could not find that model or endpoint. Check the model name and base URL in Settings.",
      502,
    );
  }
  if (response.status === 429) {
    throw new AiError(
      "Your AI provider rate limit was reached, or your account has no credit left. Wait a little, or check your provider account and spending limit.",
      429,
    );
  }
  throw new AiError(
    `The AI provider returned an error (${response.status}).${detail ? ` ${detail}` : ""}`,
    502,
  );
}

async function callProvider(
  config: AiConfig,
  messages: ChatMessage[],
  useJsonMode: boolean,
  temperature = 0.3,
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
    await throwForProviderError(response);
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
    throw new AiError("The AI returned an empty answer. Please try again.", 502);
  }
  return content;
}

/** Ask the model for a JSON object and return it parsed (unvalidated). */
export async function askForJson(
  config: AiConfig,
  systemPrompt: string,
  userPrompt: string,
): Promise<Record<string, unknown>> {
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
  let raw: string;
  try {
    raw = await callProvider(config, messages, true);
  } catch (err) {
    if (err instanceof AiError && err.message === "__RETRY_WITHOUT_JSON_MODE__") {
      raw = await callProvider(config, messages, false);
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
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        { type: "text", text: userPrompt },
        {
          type: "image_url",
          image_url: { url: imageDataUrl, detail: "high" },
        },
      ],
    },
  ];
  try {
    return await callProvider(config, messages, false, 0);
  } catch (err) {
    if (
      err instanceof AiError &&
      /image|vision|multimodal|modalit|content.{0,30}(type|part)|unsupported.{0,30}content/i.test(
        err.message,
      )
    ) {
      throw new AiError(
        "Your chosen model cannot read images. Pick a vision model in Settings, such as Gemini 3.8 Flash (free), GPT-5.5, or Groq Qwen 3.8 27B, then scan again. Printed / Screenshot scan stays free without a key.",
        502,
      );
    }
    throw err;
  }
}

/** Test the visitor's key against the provider's /models endpoint. */
export async function testConnection(
  config: AiConfig,
): Promise<{ ok: true; message: string }> {
  const response = await providerFetch(config, "/models", { method: "GET" });
  if (!response.ok) {
    await throwForProviderError(response);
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
    await throwForProviderError(response);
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
