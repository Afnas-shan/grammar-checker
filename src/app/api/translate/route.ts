import {
  AiError,
  asString,
  askForJson,
  configFromRequest,
  errorResponse,
  readJsonBody,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";
import type { TranslateResult } from "@/lib/types";

export const runtime = "nodejs";

const MAX_TEXT_LENGTH = 8000;

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const text = asString(body.text).trim();
    const targetLanguage = asString(body.targetLanguage).trim().slice(0, 60);
    if (!text) throw new AiError("Please type or paste some text first.", 400);
    if (text.length > MAX_TEXT_LENGTH) {
      throw new AiError(
        `Text is too long. Please keep it under ${MAX_TEXT_LENGTH} characters.`,
        400,
      );
    }
    if (!targetLanguage || /[^\p{L}\p{M} ()'-]/u.test(targetLanguage)) {
      throw new AiError("Please choose a language to translate to.", 400);
    }

    const systemPrompt = `You are a careful translator.
Detect the language of the input text automatically, then translate it into ${targetLanguage}.
Rules:
- Keep the meaning, tone, names, numbers, dates and links exactly. Translate naturally, not word by word.
- Keep line breaks and paragraph structure where sensible.
- If the text is already in ${targetLanguage}, return it unchanged.
- Return ONLY a JSON object: {"resultText": "the translation", "detectedLanguage": "name of the input language, in English"}
- No explanations or notes.`;

    const data = await askForJson(
      config,
      systemPrompt,
      `Text to translate:\n"""\n${text}\n"""`,
    );
    const resultText = asString(data.resultText).trim().slice(0, 20000);
    if (!resultText) {
      throw new AiError("The AI returned an empty translation. Please try again.", 502);
    }
    const result: TranslateResult = {
      resultText,
      detectedLanguage: asString(data.detectedLanguage, "Unknown").slice(0, 60),
      targetLanguage,
    };
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
