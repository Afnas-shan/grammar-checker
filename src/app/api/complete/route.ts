import {
  AiError,
  asString,
  askText,
  configFromRequest,
  errorResponse,
  readJsonBody,
  streamChatText,
} from "@/lib/ai";
import { guardAiRoute } from "@/lib/protection";
import type { WritingContext } from "@/lib/types";

export const runtime = "nodejs";

const MAX_TEXT_LENGTH = 8000;
const MAX_STREAM_CHARS = 6000;

const CONTEXTS: WritingContext[] = [
  "Email",
  "Formal",
  "Casual",
  "Technical",
  "Social",
];

const SYSTEM_PROMPT = `You continue the user's writing, like a helpful autocomplete.
Write ONLY the continuation: 1 to 3 natural sentences that follow directly from the user's text.
Use the same language, tone, and style as the user's text. Match the detected writing context.
Do not repeat any of the user's text. Do not add explanations, headings, quotes, or markdown.
Keep the user's meaning and do not invent important facts, names, dates, or promises.
If the user's text ends mid-sentence, finish that sentence first, then add at most two more sentences.`;

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; text: string }
  | { type: "error"; error: string };

function cleanContinuation(raw: string, original: string): string {
  let text = raw.trim();
  // Strip accidental markdown fences / wrapping quotes.
  text = text.replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/, "").trim();
  if (
    text.length > 2 &&
    ((text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("“") && text.endsWith("”")))
  ) {
    text = text.slice(1, -1).trim();
  }
  // If the model repeated the tail of the user's text, drop the repeat.
  const tail = original.trim().slice(-80);
  if (tail && text.startsWith(tail)) {
    text = text.slice(tail.length).trim();
  }
  return text;
}

export async function POST(request: Request) {
  try {
    guardAiRoute(request);
    const config = configFromRequest(request);
    const body = await readJsonBody(request);
    const text = asString(body.text).trim();
    if (!text) {
      throw new AiError(
        "Write a few words first, then tap Continue and the AI will carry on.",
        400,
      );
    }
    if (text.length > MAX_TEXT_LENGTH) {
      throw new AiError(
        `Text is too long. Please keep it under ${MAX_TEXT_LENGTH} characters.`,
        400,
      );
    }
    const contextRaw = asString(body.context);
    const context = CONTEXTS.includes(contextRaw as WritingContext)
      ? (contextRaw as WritingContext)
      : "Casual";

    const userPrompt = `Detected writing context: ${context}.\n\nContinue this text:\n"""\n${text}\n"""`;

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
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            /* client already gone */
          }
        };
        let raw = "";
        try {
          try {
            for await (const delta of streamChatText(
              config,
              SYSTEM_PROMPT,
              userPrompt,
              { signal: abort.signal, fast: true },
            )) {
              raw += delta;
              if (raw.length > MAX_STREAM_CHARS) {
                abort.abort();
                throw new AiError(
                  "The AI answer was too long. Please try again.",
                  502,
                );
              }
              send({ type: "delta", text: delta });
            }
          } catch (err) {
            if (abort.signal.aborted || request.signal.aborted) return;
            if (raw.length > 0) throw err; // already shown; don't restart
            // Provider cannot stream: fall back to a normal request.
            raw = await askText(config, SYSTEM_PROMPT, userPrompt, {
              fast: true,
            });
            if (raw) send({ type: "delta", text: raw });
          }
          const continuation = cleanContinuation(raw, text);
          if (!continuation) {
            throw new AiError(
              "The AI returned no continuation. Please try again.",
              502,
            );
          }
          send({ type: "done", text: continuation });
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
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
