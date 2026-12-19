/**
 * Pure helpers for the Scan tab (image -> text).
 *
 * Printed scanning is fully standalone: OCR runs in the visitor's browser
 * with the open-source Tesseract.js engine. No AI API, no API key, no
 * per-scan cost or limit, and the image never leaves the browser.
 * Handwriting mode instead uses the visitor's own AI key/model (LLM
 * vision) via /api/scan.
 * Kept free of browser APIs so these helpers are easy to unit-test.
 */

export type ScanMode = "exact" | "clean";

export interface ScanLanguage {
  /** Tesseract language code(s), e.g. "eng" or "eng+ara". */
  code: string;
  label: string;
}

/**
 * Languages offered in the Scan tab. Each language's data file downloads
 * once from the Tesseract.js CDN on first use, then is cached by the
 * browser (IndexedDB). English + Arabic is the default: this app's users
 * often scan a mix of both, and loading two languages only costs a bigger
 * first download -- after that it is cached and free.
 */
export const SCAN_LANGUAGES: ScanLanguage[] = [
  { code: "eng+ara", label: "English + Arabic" },
  { code: "eng", label: "English" },
  { code: "ara", label: "Arabic" },
  { code: "hin", label: "Hindi" },
  { code: "mal", label: "Malayalam" },
  { code: "tam", label: "Tamil" },
  { code: "urd", label: "Urdu" },
  { code: "spa", label: "Spanish" },
  { code: "fra", label: "French" },
];

export const DEFAULT_SCAN_LANGUAGE = "eng+ara";

export function normalizeScanLanguage(value: unknown): string {
  return SCAN_LANGUAGES.some((lang) => lang.code === value)
    ? (value as string)
    : DEFAULT_SCAN_LANGUAGE;
}

export function normalizeScanMode(value: unknown): ScanMode {
  return value === "clean" ? "clean" : "exact";
}

/** Tidy raw OCR output without changing the words or line structure. */
export function exactScanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const LIST_LINE_RE = /^\s*(?:[-*\u2022\u00b7\u25aa\u25e6]|\d{1,3}[.)])\s+/;

/**
 * Clean mode: join wrapped lines inside a paragraph into full sentences,
 * collapse extra blank lines and repeated spaces. List items and paragraph
 * breaks are kept. Pure local text processing -- no AI involved.
 */
export function cleanScanText(raw: string): string {
  const paragraphs = exactScanText(raw).split(/\n\s*\n/);
  const cleaned = paragraphs.map((paragraph) => {
    const lines = paragraph
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const out: string[] = [];
    for (const line of lines) {
      const prev = out[out.length - 1];
      if (
        prev !== undefined &&
        !LIST_LINE_RE.test(line) &&
        !LIST_LINE_RE.test(prev)
      ) {
        // Join a wrapped line onto the previous one. A trailing hyphen is
        // a word split across lines, so join without a space.
        out[out.length - 1] = prev.endsWith("-")
          ? prev.slice(0, -1) + line
          : `${prev} ${line}`;
      } else {
        out.push(line);
      }
    }
    return out.join("\n").replace(/[ \t]{2,}/g, " ");
  });
  return cleaned.filter(Boolean).join("\n\n").trim();
}

/** Apply the chosen mode to raw OCR text. */
export function formatScanText(raw: string, mode: ScanMode): string {
  return mode === "clean" ? cleanScanText(raw) : exactScanText(raw);
}
