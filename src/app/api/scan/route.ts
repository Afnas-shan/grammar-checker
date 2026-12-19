import {
  askVisionText,
  configFromRequest,
  errorResponse,
  readJsonBody,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";
import {
  NO_TEXT_MARKER,
  cleanScanText,
  normalizeScanMode,
  validateImageDataUrl,
  type ScanMode,
} from "@/lib/scan";
import type { ScanResult } from "@/lib/types";

export const runtime = "nodejs";

const MAX_RESULT_LENGTH = 30_000;

function systemPrompt(mode: ScanMode): string {
  const layout =
    mode === "clean"
      ? `- Join lines that were only wrapped by the width of the page or screen into full sentences and paragraphs, so the text reads naturally when pasted elsewhere.
- Still keep real paragraph breaks, headings, lists and table structure.`
      : `- Preserve the layout: keep line breaks, blank lines between paragraphs, indentation of lists, and the order of headings and captions exactly as they appear.`;
  return `You are a precise OCR transcription engine. Copy ALL text visible in the image so the user can paste it elsewhere.

Rules:
- Transcribe every readable word, number and symbol, including small text, headers, footers, labels, captions, buttons and handwriting.
- Use correct reading order (top to bottom; for columns, finish one column before the next; for forms, keep each label with its value).
${layout}
- Keep lists as lists (keep bullets or numbers as shown). If the text is a table, output it as a Markdown table with the same rows and columns.
- Keep the original language and script exactly. Do NOT translate.
- Do NOT correct spelling or grammar, summarise, explain, comment, or add anything that is not in the image. Copy mistakes exactly as written.
- For a word or character that is truly impossible to read, write [unclear] in its place. Do not guess names, numbers, codes or amounts.
- Output ONLY the transcribed text. No introduction, no code fence, no closing remark.
- If the image contains no readable text at all, output exactly: ${NO_TEXT_MARKER}`;
}

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const validation = validateImageDataUrl(body.image);
    if (!validation.ok) {
      return Response.json({ error: validation.error }, { status: 400 });
    }
    const mode = normalizeScanMode(body.mode);

    // The image goes to the visitor's own provider for this request only;
    // it is never stored or logged on this server.
    const raw = await askVisionText(
      config,
      systemPrompt(mode),
      "Transcribe all text in this image exactly, following the rules.",
      validation.image,
    );

    const { text, noText } = cleanScanText(raw);
    const result: ScanResult = {
      text: text.slice(0, MAX_RESULT_LENGTH),
      noText,
    };
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
