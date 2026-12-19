import type { AiSettings, SavedCheck, SavedDetect, SavedEmail, SavedRewrite } from "./types";

const CHECKS_KEY = "grammar-checker:checks";
const EMAILS_KEY = "grammar-checker:emails";
const DETECTS_KEY = "grammar-checker:detects";
const REWRITES_KEY = "grammar-checker:rewrites";
const SETTINGS_KEY = "grammar-checker:settings";
const MAX_ITEMS = 50;

function load<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function save<T>(key: string, items: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    /* storage full or unavailable — ignore */
  }
}

export function loadChecks(): SavedCheck[] {
  return load<SavedCheck>(CHECKS_KEY);
}
export function saveChecks(items: SavedCheck[]): void {
  save(CHECKS_KEY, items);
}
export function loadEmails(): SavedEmail[] {
  return load<SavedEmail>(EMAILS_KEY);
}
export function saveEmails(items: SavedEmail[]): void {
  save(EMAILS_KEY, items);
}
export function loadDetects(): SavedDetect[] {
  return load<SavedDetect>(DETECTS_KEY);
}
export function saveDetects(items: SavedDetect[]): void {
  save(DETECTS_KEY, items);
}
export function loadRewrites(): SavedRewrite[] {
  return load<SavedRewrite>(REWRITES_KEY);
}
export function saveRewrites(items: SavedRewrite[]): void {
  save(REWRITES_KEY, items);
}

export const DEFAULT_SETTINGS: AiSettings = {
  apiKey: "",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
};

export function loadSettings(): AiSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      baseUrl:
        typeof parsed.baseUrl === "string" && parsed.baseUrl
          ? parsed.baseUrl
          : DEFAULT_SETTINGS.baseUrl,
      model:
        typeof parsed.model === "string" && parsed.model
          ? parsed.model
          : DEFAULT_SETTINGS.model,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AiSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

export function clearSettings(): void {
  try {
    window.localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}
