import {
  AiError,
  asScore,
  asString,
  askForJson,
  configFromRequest,
  errorResponse,
  readJsonBody,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";
import type { CheckResult, Issue, WritingContext } from "@/lib/types";

export const runtime = "nodejs";

const MAX_TEXT_LENGTH = 8000;

const SYSTEM_PROMPT = `You are a friendly grammar checker and writing coach, like Grammarly.
The user may write in ANY language. Always reply in the same language as the user's text.
Check grammar, spelling, punctuation, clarity, vocabulary (word choice), and sentence structure.
Explain every fix in very simple words, as if teaching a beginner.
Respect the user's writing goals (audience, formality, domain) when you correct and rewrite.
Keep the user's meaning. Do not add new facts.
Return ONLY a JSON object with exactly this shape:
{
  "correctedText": "the full text with all fixes applied",
  "tone": "one or two words, e.g. Friendly, Formal, Neutral, Frustrated, Confident",
  "scores": {
    "overall": 0-100,
    "correctness": 0-100,
    "clarity": 0-100,
    "engagement": 0-100,
    "delivery": 0-100
  },
  "issues": [
    {
      "original": "the wrong part, copied exactly from the text",
      "replacement": "the fixed part",
      "category": "Grammar | Spelling | Punctuation | Clarity | Vocabulary | Sentence structure",
      "explanation": "why, in one simple sentence"
    }
  ],
  "rewrites": {
    "formal": "the corrected text rewritten in a formal, professional way",
    "friendly": "the corrected text rewritten in a warm, friendly way",
    "concise": "the corrected text rewritten as short and clear as possible"
  }
}
The detected writing context tells you how strict to be: Casual/Social = do not flag slang, chat shorthand, or contractions as errors; Email/Formal = be strict about politeness, capitalisation, and punctuation; Technical = respect code, commands, product names, and technical terms, and do not "correct" them.
Scores describe the ORIGINAL text before fixes. If the text is already correct, issues is an empty list and scores are high. List at most 30 issues, most important first.`;

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const text = asString(body.text).trim();
    if (!text) {
      throw new AiError("Please write or paste some text first.", 400);
    }
    if (text.length > MAX_TEXT_LENGTH) {
      throw new AiError(
        `Text is too long. Please keep it under ${MAX_TEXT_LENGTH} characters.`,
        400,
      );
    }
    const goals =
      typeof body.goals === "object" && body.goals !== null
        ? (body.goals as Record<string, unknown>)
        : {};
    const audience = asString(goals.audience, "General").slice(0, 60);
    const formality = asString(goals.formality, "Neutral").slice(0, 60);
    const domain = asString(goals.domain, "General").slice(0, 60);
    const contexts: WritingContext[] = [
      "Email",
      "Formal",
      "Casual",
      "Technical",
      "Social",
    ];
    const contextRaw = asString(body.context);
    const context = contexts.includes(contextRaw as WritingContext)
      ? (contextRaw as WritingContext)
      : undefined;

    const data = await askForJson(
      config,
      SYSTEM_PROMPT,
      `Writing goals: audience = ${audience}, formality = ${formality}, domain = ${domain}. Detected writing context: ${context ?? "unknown"}.\n\nText to check:\n"""\n${text}\n"""`,
    );

    const scoresRaw =
      typeof data.scores === "object" && data.scores !== null
        ? (data.scores as Record<string, unknown>)
        : {};
    const rewritesRaw =
      typeof data.rewrites === "object" && data.rewrites !== null
        ? (data.rewrites as Record<string, unknown>)
        : {};
    const correctedText = asString(data.correctedText, text);

    const issues: Issue[] = Array.isArray(data.issues)
      ? data.issues
          .filter(
            (i): i is Record<string, unknown> =>
              typeof i === "object" && i !== null,
          )
          .map((i) => ({
            original: asString(i.original),
            replacement: asString(i.replacement),
            category: asString(i.category, "Grammar"),
            explanation: asString(i.explanation),
          }))
          .filter((i) => i.original || i.replacement)
          .slice(0, 30)
      : [];

    const result: CheckResult = {
      correctedText,
      tone: asString(data.tone, "Neutral"),
      scores: {
        overall: asScore(scoresRaw.overall),
        correctness: asScore(scoresRaw.correctness),
        clarity: asScore(scoresRaw.clarity),
        engagement: asScore(scoresRaw.engagement),
        delivery: asScore(scoresRaw.delivery),
      },
      issues,
      rewrites: {
        formal: asString(rewritesRaw.formal, correctedText),
        friendly: asString(rewritesRaw.friendly, correctedText),
        concise: asString(rewritesRaw.concise, correctedText),
      },
      source: "ai",
      context,
    };

    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
