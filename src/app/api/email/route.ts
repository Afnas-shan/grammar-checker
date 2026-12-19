import {
  AiError,
  asString,
  asStringArray,
  askForJson,
  configFromRequest,
  errorResponse,
  readJsonBody,
  streamChatText,
} from "@/lib/ai";
import { parseEmailText, toEmailResult } from "@/lib/email-stream";
import { guardAiRoute } from "@/lib/protection";
import type { EmailResult } from "@/lib/types";

export const runtime = "nodejs";

const MAX_IDEA_LENGTH = 4000;
const MAX_STREAM_CHARS = 30_000;

const BASE_PROMPT = `You write professional emails for people who explain their idea in simple words.
Write in the same language as the user's idea (if the idea is in English, write in English).
Make the email polite, clear, and professional, with a greeting, short paragraphs, and a polite closing.
Keep the user's meaning. Do not invent facts, dates, names, or promises that are not in the idea.
If the sender's name is given, sign with it. If not, end with a closing line only (no fake name).`;

// Delimited plain text streams cleanly: the body can be shown as it is
// written, with no JSON escaping to undo.
const STREAM_PROMPT = `${BASE_PROMPT}
Reply in exactly this format, with no markdown fences and nothing before or after:
Subject: <the best subject line, short and clear>
Alternative subject: <another subject line>
Alternative subject: <one more subject line>
---
<the full email text, with line breaks between paragraphs>`;

// Original JSON format, used only if streaming fails before any text.
const JSON_PROMPT = `${BASE_PROMPT}
Return ONLY a JSON object with exactly this shape:
{
  "subject": "the best subject line, short and clear",
  "alternativeSubjects": ["another subject line", "one more subject line"],
  "body": "the full email text, with line breaks between paragraphs"
}`;

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "status"; phase: string }
  | { type: "done"; result: EmailResult }
  | { type: "error"; error: string };

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const idea = asString(body.idea).trim();
    if (!idea) {
      throw new AiError("Please write your idea in simple words first.", 400);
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

    const userPrompt = [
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
    ].join("\n");

    const encoder = new TextEncoder();
    const abort = new AbortController();
    const onRequestAbort = () => abort.abort();
    if (request.signal.aborted) abort.abort();
    else
      request.signal.addEventListener("abort", onRequestAbort, {
        once: true,
      });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: StreamEvent) => {
          try {
            controller.enqueue(
              encoder.encode(`${JSON.stringify(event)}\n`),
            );
          } catch {
            /* client already gone */
          }
        };
        let raw = "";
        try {
          try {
            for await (const delta of streamChatText(
              config,
              STREAM_PROMPT,
              userPrompt,
              { signal: abort.signal, fast: true },
            )) {
              raw += delta;
              if (raw.length > MAX_STREAM_CHARS) {
                abort.abort();
                throw new AiError(
                  "The AI answer was too long. Please try again with a shorter idea.",
                  502,
                );
              }
              send({ type: "delta", text: delta });
            }
          } catch (err) {
            if (abort.signal.aborted || request.signal.aborted) return;
            if (raw.length > 0) throw err; // already shown; don't restart
            // Streaming failed before any text (provider/model does not
            // support it, busy free model, ...): fall back to the
            // original non-streaming JSON request so email still works.
            send({ type: "status", phase: "fallback" });
            const data = await askForJson(config, JSON_PROMPT, userPrompt, {
              fast: true,
            });
            const result: EmailResult = {
              subject: asString(data.subject, "Email"),
              alternativeSubjects: asStringArray(
                data.alternativeSubjects,
                4,
              ),
              body: asString(data.body),
            };
            if (!result.body) {
              throw new AiError(
                "The AI returned an empty email. Please try again.",
                502,
              );
            }
            send({ type: "done", result });
            return;
          }

          if (abort.signal.aborted || request.signal.aborted) return;
          const result = toEmailResult(parseEmailText(raw));
          if (!result.body) {
            // Stream completed but produced nothing usable: one
            // non-streaming try before giving up.
            send({ type: "status", phase: "fallback" });
            const data = await askForJson(config, JSON_PROMPT, userPrompt, {
              fast: true,
            });
            const fallback: EmailResult = {
              subject: asString(data.subject, "Email"),
              alternativeSubjects: asStringArray(
                data.alternativeSubjects,
                4,
              ),
              body: asString(data.body),
            };
            if (!fallback.body) {
              throw new AiError(
                "The AI returned an empty email. Please try again.",
                502,
              );
            }
            send({ type: "done", result: fallback });
            return;
          }
          send({ type: "done", result });
        } catch (err) {
          if (abort.signal.aborted || request.signal.aborted) return;
          send({
            type: "error",
            error:
              err instanceof AiError
                ? err.message
                : "Something went wrong. Please try again.",
          });
        } finally {
          request.signal.removeEventListener("abort", onRequestAbort);
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        }
      },
      cancel() {
        abort.abort();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
