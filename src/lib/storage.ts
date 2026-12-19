import type {
  AiSettings,
  SavedCheck,
  SavedDetect,
  SavedEmail,
  SavedRewrite,
  SavedScan,
} from "./types";

const CHECKS_KEY = "grammar-checker:checks";
const EMAILS_KEY = "grammar-checker:emails";
const DETECTS_KEY = "grammar-checker:detects";
const REWRITES_KEY = "grammar-checker:rewrites";
const SCANS_KEY = "grammar-checker:scans";
const MAX_SCANS = 30;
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

export function loadScans(): SavedScan[] {
  return load<SavedScan>(SCANS_KEY)
    .filter(
      (scan) =>
        scan &&
        typeof scan.id === "string" &&
        typeof scan.createdAt === "number" &&
        typeof scan.text === "string",
    )
    .map((scan): SavedScan => ({
      ...scan,
      // A missing thumbnail must never hide the saved text itself.
      thumbnail: typeof scan.thumbnail === "string" ? scan.thumbnail : "",
      mode: scan.mode === "clean" ? "clean" : "exact",
      kind: scan.kind === "handwriting" ? "handwriting" : "printed",
    }))
    .slice(0, MAX_SCANS);
}

/**
 * Save scans (newest first, at most 30). Thumbnails make these bigger than
 * other history, so if browser storage is full, thumbnails are dropped
 * first (oldest first) and only then are oldest scans dropped — the copied
 * text itself is the last thing to go, so a successful scan still appears
 * in All Scans even when storage is nearly full. Returns the list that was
 * actually saved, so the UI never shows scans that would vanish on refresh.
 */
export function saveScans(items: SavedScan[]): SavedScan[] {
  let next = items.slice(0, MAX_SCANS);
  while (next.length > 0) {
    try {
      window.localStorage.setItem(SCANS_KEY, JSON.stringify(next));
      return next;
    } catch {
      // Drop the oldest remaining thumbnail before dropping any text.
      let stripped = false;
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i].thumbnail) {
          next = next.map((scan, index) =>
            index === i ? { ...scan, thumbnail: "" } : scan,
          );
          stripped = true;
          break;
        }
      }
      if (!stripped) {
        next = next.slice(0, Math.max(0, next.length - 1));
      }
    }
  }
  try {
    window.localStorage.removeItem(SCANS_KEY);
  } catch {
    /* ignore */
  }
  return [];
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
