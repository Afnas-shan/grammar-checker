/**
 * Pure helpers for the Scan tab (image → text).
 * Kept free of browser/server APIs so they are easy to unit-test.
 */

export type ScanMode = "exact" | "clean";

/** The model returns exactly this when the image contains no readable text. */
export const NO_TEXT_MARKER = "[[NO_TEXT_FOUND]]";

/** Cap on the image data URL sent to /api/scan (~7.5 MB of image bytes). */
export const MAX_IMAGE_DATA_URL_LENGTH = 10 * 1024 * 1024;

const IMAGE_DATA_URL_RE =
  /^data:image\/(?:jpeg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/;

export type ImageValidation =
  | { ok: true; image: string }
  | { ok: false; error: string };

/** Validate an image data URL from the client before sending it to a provider. */
export function validateImageDataUrl(value: unknown): ImageValidation {
  if (typeof value !== "string" || !value) {
    return {
      ok: false,
      error: "Please choose a photo or screenshot first, then tap Scan.",
    };
  }
  if (value.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return {
      ok: false,
      error:
        "That image is too large. Please choose a smaller photo or screenshot and try again.",
    };
  }
  const match = IMAGE_DATA_URL_RE.exec(value);
  if (!match) {
    return {
      ok: false,
      error:
        "That file is not a supported image. Please use a JPEG, PNG, WebP or GIF photo or screenshot.",
    };
  }
  // Base64 payloads are always a multiple of 4 characters.
  if (match[1].length % 4 !== 0) {
    return {
      ok: false,
      error: "That image looks damaged. Please choose it again and try once more.",
    };
  }
  return { ok: true, image: value };
}

export function normalizeScanMode(value: unknown): ScanMode {
  return value === "clean" ? "clean" : "exact";
}

/**
 * Clean up raw model output: strip a code fence if the model added one,
 * and detect the no-text marker. Returns the text to show the user.
 */
export function cleanScanText(raw: string): { text: string; noText: boolean } {
  let text = raw.trim();
  text = text
    .replace(/^```(?:text|markdown|md)?\s*\n?/i, "")
    .replace(/\n?```\s*$/, "")
    .trim();
  if (!text || text === NO_TEXT_MARKER) {
    return { text: "", noText: true };
  }
  // A marker mixed into otherwise real text should not reach the user.
  text = text.replaceAll(NO_TEXT_MARKER, "").trim();
  if (!text) return { text: "", noText: true };
  return { text, noText: false };
}
