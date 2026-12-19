import {
  AiError,
  asString,
  askForJson,
  configFromRequest,
  errorResponse,
  readJsonBody,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";
import type { RewriteResult } from "@/lib/types";

export const runtime = "nodejs";

const MAX_TEXT_LENGTH = 8000;

const REWRITE_MODES = [
  "Improve",
  "Rephrase",
  "Shorten",
  "Expand",
  "Friendly",
  "Formal",
  "Professional",
] as const;

const MODE_GUIDE: Record<string, string> = {
  Improve:
    "Polish the text: fix grammar, spelling and punctuation, and make it clearer and smoother, keeping the writer's voice.",
  Rephrase:
    "Say the same thing in different words and sentence structure, keeping the meaning exactly.",
  Shorten:
    "Make the text noticeably shorter while keeping all important meaning. Cut filler and repetition.",
  Expand:
    "Make the text longer and more detailed, adding helpful detail and smoother flow without inventing false facts.",
  Friendly: "Rewrite in a warm, friendly, natural tone.",
  Formal: "Rewrite in a formal, polite tone suitable for official writing.",
  Professional:
    "Rewrite in a clear professional tone suitable for work emails and documents.",
};

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const text = asString(body.text).trim();
    const mode = asString(body.mode).trim();
    if (!text) throw new AiError("Please type or paste some text first.", 400);
    if (text.length > MAX_TEXT_LENGTH) {
      throw new AiError(
        `Text is too long. Please keep it under ${MAX_TEXT_LENGTH} characters.`,
        400,
      );
    }
    if (!(REWRITE_MODES as readonly string[]).includes(mode)) {
      throw new AiError("Please choose a rewrite style.", 400);
    }

    const systemPrompt = `You rewrite text for the user, like a writing assistant keyboard.
The text may be in ANY language. Rewrite it in the SAME language as the input.
Style for this rewrite: ${mode} — ${MODE_GUIDE[mode]}
Rules:
- Preserve the meaning, facts, names, numbers, dates and links exactly. Do not invent new facts.
- Keep line breaks and paragraph structure where sensible.
- Return ONLY a JSON object: {"resultText": "the rewritten text"}
- No explanations, no notes, no quotation marks around the whole result.`;

    const data = await askForJson(
      config,
      systemPrompt,
      `Text to rewrite:\n"""\n${text}\n"""`,
    );
    const resultText = asString(data.resultText).trim().slice(0, 20000);
    if (!resultText) {
      throw new AiError("The AI returned an empty rewrite. Please try again.", 502);
    }
    const result: RewriteResult = { resultText, mode };
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
