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
import type { EmailResult } from "@/lib/types";

export const runtime = "nodejs";

const MAX_IDEA_LENGTH = 4000;

const SYSTEM_PROMPT = `You write professional emails for people who explain their idea in simple words.
Write in the same language as the user's idea (if the idea is in English, write in English).
Make the email polite, clear, and professional, with a greeting, short paragraphs, and a polite closing.
Keep the user's meaning. Do not invent facts, dates, names, or promises that are not in the idea.
If the sender's name is given, sign with it. If not, end with a closing line only (no fake name).
Return ONLY a JSON object with exactly this shape:
{
  "subject": "the best subject line, short and clear",
  "alternativeSubjects": ["another subject line", "one more subject line"],
  "body": "the full email text, with line breaks between paragraphs"
}`;

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const idea = asString(body.idea).trim();
    if (!idea) {
      throw new AiError(
        "Please write your idea in simple words first.",
        400,
      );
    }
    if (idea.length > MAX_IDEA_LENGTH) {
      throw new AiError(
        `Your idea is too long. Please keep it under ${MAX_IDEA_LENGTH} characters.`,
        400,
      );
    }
    const emailType = asString(body.emailType, "General").slice(0, 80);
    const tone = asString(body.tone, "Professional").slice(0, 80);
    const to = asString(body.to).trim().slice(0, 120);
    const senderName = asString(body.senderName).trim().slice(0, 120);

    const data = await askForJson(
      config,
      SYSTEM_PROMPT,
      [
        `Email type: ${emailType}`,
        `Tone: ${tone}`,
        to ? `The email is for: ${to}` : "The email is for: (not given)",
        senderName
          ? `Sender name: ${senderName}`
          : "Sender name: (not given)",
        "",
        "My idea in simple words:",
        `"""`,
        idea,
        `"""`,
      ].join("\n"),
    );

    const result: EmailResult = {
      subject: asString(data.subject, "Email"),
      alternativeSubjects: asStringArray(data.alternativeSubjects, 4),
      body: asString(data.body),
    };
    if (!result.body) {
      throw new AiError(
        "The AI returned an empty email. Please try again.",
        502,
      );
    }
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
