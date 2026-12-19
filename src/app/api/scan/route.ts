import {
  AiError,
  asString,
  askVisionText,
  configFromRequest,
  errorResponse,
  readJsonBody,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";

export const runtime = "nodejs";

/**
 * Handwriting scan only. Printed / Screenshot scan never calls this route:
 * it runs standalone in the browser with Tesseract.js, free and keyless.
 * Here the image is sent to the visitor's own AI provider (their key,
 * their model) through this server and is never stored or logged.
 */

// About 7.5 MB of image bytes once base64 is decoded.
const MAX_IMAGE_DATA_URL_LENGTH = 10_000_000;
const IMAGE_DATA_URL_RE =
  /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const NO_TEXT_MARKER = "[[NO_TEXT_FOUND]]";

const SYSTEM_PROMPT = `You transcribe handwriting from an image, exactly as written.
- Output ONLY the handwritten text. No explanation, no translation, no summary, no markdown code fences.
- Keep the original language and script exactly. Do not translate.
- Preserve line breaks, paragraphs and lists as they appear.
- Copy spelling, numbers, names and punctuation as written; do not correct or improve the writing.
- If a word is truly illegible, write [unclear] in its place.
- Ignore printed text, page furniture and background objects unless they are part of the handwriting.
- If there is no readable handwriting in the image, output exactly ${NO_TEXT_MARKER} and nothing else.`;

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const image = asString(body.image).trim();

    if (!image) {
      throw new AiError("Please choose a handwriting image first.", 400);
    }
    if (image.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new AiError(
        "That image is too large to send. Try a smaller photo, or select only the part you want to copy.",
        400,
      );
    }
    if (!IMAGE_DATA_URL_RE.test(image)) {
      throw new AiError(
        "That image could not be read. Please choose a JPEG, PNG, WebP or GIF image.",
        400,
      );
    }

    const raw = await askVisionText(
      config,
      SYSTEM_PROMPT,
      "Transcribe all the handwriting in this image exactly as written.",
      image,
    );
    const text = raw
      .trim()
      .replace(/^```[a-z]*\s*/i, "")
      .replace(/\s*```$/, "")
      .trim()
      .slice(0, 20_000);

    if (!text || text.includes(NO_TEXT_MARKER)) {
      return Response.json({ text: "", noText: true });
    }
    return Response.json({ text, noText: false });
  } catch (err) {
    return errorResponse(err);
  }
}
