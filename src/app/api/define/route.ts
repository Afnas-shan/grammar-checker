import {
  AiError,
  asString,
  asStringArray,
  askForJson,
  configFromRequest,
  errorResponse,
  readJsonBody,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";
import type { DefinitionResult } from "@/lib/types";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `You are a simple dictionary for language learners.
Explain the word in very simple words, in the same language as the word/context.
Return ONLY a JSON object with exactly this shape:
{
  "word": "the word",
  "partOfSpeech": "noun | verb | adjective | adverb | pronoun | preposition | conjunction | other",
  "definition": "the meaning in one or two simple sentences",
  "synonyms": ["similar word", "similar word", "similar word"],
  "example": "one short example sentence using the word"
}`;

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const word = asString(body.word).trim().slice(0, 60);
    if (!word) {
      throw new AiError("No word was given.", 400);
    }
    const context = asString(body.context).trim().slice(0, 500);

    const data = await askForJson(
      config,
      SYSTEM_PROMPT,
      context
        ? `Word: ${word}\nSentence it appears in: ${context}`
        : `Word: ${word}`,
    );

    const result: DefinitionResult = {
      word: asString(data.word, word),
      partOfSpeech: asString(data.partOfSpeech, "other"),
      definition: asString(data.definition),
      synonyms: asStringArray(data.synonyms, 8),
      example: asString(data.example),
    };
    if (!result.definition) {
      throw new AiError(
        "No definition found. Please try another word.",
        502,
      );
    }
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
