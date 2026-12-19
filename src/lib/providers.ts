/**
 * AI provider presets shown in Settings.
 *
 * Every provider here speaks the OpenAI-compatible chat API, so the rest
 * of the app only needs a base URL, a model name, and the visitor's own
 * key for that provider. Gemini, Groq, and OpenRouter have free tiers,
 * so people can use Bayanly without paying — each provider still needs
 * its own key (an OpenAI key will not work on Gemini, and so on).
 */

export interface CuratedModel {
  label: string;
  id: string;
  /** Short simple note, e.g. what it is best for. */
  note?: string;
  /** True when this model is on the provider's free tier. */
  free?: boolean;
}

export interface ProviderPreset {
  id: "openai" | "gemini" | "groq" | "openrouter" | "custom";
  label: string;
  baseUrl: string;
  model: string;
  free?: boolean;
  keyHint: string;
  keyPlaceholder: string;
  /** Where to get a key for this provider. */
  keyUrl?: string;
  keyLinkLabel?: string;
  /** One short note shown under the provider buttons. */
  note?: string;
  models: CuratedModel[];
}

const OPENAI_MODELS: CuratedModel[] = [
  { label: "GPT-6", id: "gpt-6" },
  { label: "GPT-5.6", id: "gpt-5.6" },
  { label: "GPT-5.5", id: "gpt-5.5", note: "Best quality, reads handwriting" },
  { label: "GPT-4.1", id: "gpt-4.1", note: "Reads handwriting" },
  { label: "o3", id: "o3" },
  { label: "o4-mini", id: "o4-mini", note: "Cheaper and faster" },
];

export const PRESETS: ProviderPreset[] = [
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    keyHint: "Use your OpenAI key here. It starts with sk-…",
    keyPlaceholder: "Paste your OpenAI key (sk-…)",
    keyUrl: "https://platform.openai.com/api-keys",
    keyLinkLabel: "Get an OpenAI key",
    note: "Paid, best quality. A small model costs very little — set a spending limit in your OpenAI account.",
    models: OPENAI_MODELS,
  },
  {
    id: "gemini",
    label: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    model: "gemini-3.8-flash",
    free: true,
    keyHint: "Use your Gemini key here — it is different from an OpenAI key.",
    keyPlaceholder: "Paste your Gemini key",
    keyUrl: "https://aistudio.google.com/apikey",
    keyLinkLabel: "Get a free Gemini key",
    note: "Free tier, no card needed, and Flash models read handwriting well. On the free tier Google may use what you send to improve its products, so avoid private documents.",
    models: [
      {
        label: "Gemini 3.8 Flash",
        id: "gemini-3.8-flash",
        note: "Recommended — handwriting + grammar",
        free: true,
      },
      {
        label: "Gemini 3.6 Flash",
        id: "gemini-3.6-flash",
        note: "Reads handwriting",
        free: true,
      },
      {
        label: "Gemini 3.5 Flash-Lite",
        id: "gemini-3.5-flash-lite",
        note: "Fastest free option",
        free: true,
      },
    ],
  },
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "openai/gpt-oss-120b",
    free: true,
    keyHint: "Use your Groq key here. It starts with gsk_…",
    keyPlaceholder: "Paste your Groq key (gsk_…)",
    keyUrl: "https://console.groq.com/keys",
    keyLinkLabel: "Get a free Groq key",
    note: "Free tier with daily limits, very fast for grammar. For handwriting pick the Qwen vision model below.",
    models: [
      {
        label: "GPT-OSS 120B",
        id: "openai/gpt-oss-120b",
        note: "Recommended for grammar",
        free: true,
      },
      {
        label: "GPT-OSS 20B",
        id: "openai/gpt-oss-20b",
        note: "Faster, lighter",
        free: true,
      },
      {
        label: "Qwen 3.8 27B",
        id: "qwen/qwen3.8-27b",
        note: "Vision — for handwriting",
        free: true,
      },
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    free: true,
    keyHint: "Use your OpenRouter key here. It starts with sk-or-…",
    keyPlaceholder: "Paste your OpenRouter key (sk-or-…)",
    keyUrl: "https://openrouter.ai/settings/keys",
    keyLinkLabel: "Get a free OpenRouter key",
    note: "Free models (names ending :free) need no card, up to about 50 requests a day. “Free Models Router” picks a free model for you.",
    models: [
      {
        label: "Free Models Router",
        id: "openrouter/free",
        note: "Picks a free model automatically",
        free: true,
      },
      ...OPENAI_MODELS,
    ],
  },
  {
    id: "custom",
    label: "Custom",
    baseUrl: "",
    model: "",
    keyHint: "Any OpenAI-compatible provider. Use its https base URL and its own key.",
    keyPlaceholder: "Paste your provider key",
    note: "For any other OpenAI-compatible provider. Handwriting needs a vision model.",
    models: OPENAI_MODELS,
  },
];

export type PresetId = ProviderPreset["id"];

export function presetFor(baseUrl: string): PresetId {
  const normalised = baseUrl.trim().replace(/\/+$/, "");
  const match = PRESETS.find(
    (p) => p.baseUrl && p.baseUrl.replace(/\/+$/, "") === normalised,
  );
  return match ? match.id : "custom";
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Does a provider model id match a curated id?
 * Accepts the exact alias, a prefixed id (openai/gpt-5.5, models/gemini-…),
 * a :free variant, and dated/version snapshots (o3-2025-04-16,
 * gpt-6-preview, ...). Curated ids that contain a slash themselves
 * (Groq's openai/gpt-oss-120b, openrouter/free) must match in full, so
 * the slash is never stripped by mistake.
 * Rejects different models that merely start the same way
 * (gpt-5.5-chat, gpt-4.1-mini, o3-mini, o4-mini-deep-research, ...).
 */
export function matchesCurated(providerId: string, curatedId: string): boolean {
  const lower = providerId.toLowerCase().replace(/:free$/, "");
  const curated = curatedId.toLowerCase();
  const suffix = new RegExp(
    `^${escapeRegExp(curated)}-(\\d{4}-\\d{2}-\\d{2}|\\d{4}|preview|latest)(-|$)`,
  );
  if (curated.includes("/")) {
    return lower === curated || suffix.test(lower);
  }
  const bare = lower.split("/").pop() as string;
  return bare === curated || suffix.test(bare);
}

/** Prefer exact alias, then newest dated snapshot, then preview/latest. */
export function curatedRank(
  providerId: string,
  curatedId: string,
): [number, string] {
  const lower = providerId.toLowerCase();
  const freePenalty = lower.endsWith(":free") ? 10 : 0;
  const curated = curatedId.toLowerCase();
  const stripped = lower.replace(/:free$/, "");
  const comparable = curated.includes("/")
    ? stripped
    : (stripped.split("/").pop() as string);
  if (comparable === curated) return [freePenalty, ""];
  const date = comparable.match(/-(\d{4}-\d{2}-\d{2}|\d{4})(-|$)/);
  if (date) return [2 + freePenalty, date[1]];
  return [3 + freePenalty, ""];
}
