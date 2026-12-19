import { loadSettings } from "./storage";
import type { EmailResult } from "./types";

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  const settings = loadSettings();
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(settings.apiKey
          ? {
              "x-ai-api-key": settings.apiKey,
              "x-ai-base-url": settings.baseUrl,
              "x-ai-model": settings.model,
            }
          : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("No connection. Check your internet and try again.");
  }
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok || !data) {
    throw new Error(
      data?.error ?? "Something went wrong. Please try again.",
    );
  }
  return data;
}

/**
 * Stream an email from /api/email (NDJSON events). onDelta receives raw
 * text pieces as the model writes; resolves with the final EmailResult.
 * Throws an AbortError if the caller's signal aborts.
 */
export async function streamEmail(
  body: unknown,
  options: {
    signal?: AbortSignal;
    onDelta?: (text: string) => void;
    onStatus?: (phase: string) => void;
  },
): Promise<EmailResult> {
  const settings = loadSettings();
  let response: Response;
  try {
    response = await fetch("/api/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(settings.apiKey
          ? {
              "x-ai-api-key": settings.apiKey,
              "x-ai-base-url": settings.baseUrl,
              "x-ai-model": settings.model,
            }
          : {}),
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    throw new Error("No connection. Check your internet and try again.");
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok || !response.body || contentType.includes("application/json")) {
    const data = (await response.json().catch(() => null)) as
      | (EmailResult & { error?: string })
      | null;
    if (!response.ok || !data) {
      throw new Error(data?.error ?? "Something went wrong. Please try again.");
    }
    return data;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: EmailResult | null = null;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let event: {
          type?: string;
          text?: string;
          phase?: string;
          result?: EmailResult;
          error?: string;
        };
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === "delta" && typeof event.text === "string") {
          options.onDelta?.(event.text);
        } else if (event.type === "status" && event.phase) {
          options.onStatus?.(event.phase);
        } else if (event.type === "done" && event.result) {
          result = event.result;
        } else if (event.type === "error") {
          throw new Error(
            event.error ?? "Something went wrong. Please try again.",
          );
        }
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* already closed */
    }
  }
  if (!result) {
    throw new Error("The connection ended before the email finished. Please try again.");
  }
  return result;
}

/**
 * Stream plain text from an NDJSON endpoint (delta/done/error events),
 * e.g. /api/complete for "Continue writing". onDelta receives pieces
 * as the model writes; resolves with the full text.
 */
export async function streamText(
  url: string,
  body: unknown,
  options: {
    signal?: AbortSignal;
    onDelta?: (text: string) => void;
  },
): Promise<string> {
  const settings = loadSettings();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(settings.apiKey
          ? {
              "x-ai-api-key": settings.apiKey,
              "x-ai-base-url": settings.baseUrl,
              "x-ai-model": settings.model,
            }
          : {}),
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    throw new Error("No connection. Check your internet and try again.");
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok || !response.body || contentType.includes("application/json")) {
    const data = (await response.json().catch(() => null)) as
      | { text?: string; error?: string }
      | null;
    if (!response.ok || !data) {
      throw new Error(data?.error ?? "Something went wrong. Please try again.");
    }
    if (data.text) options.onDelta?.(data.text);
    return data.text ?? "";
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  let doneText: string | null = null;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let event: { type?: string; text?: string; error?: string };
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === "delta" && typeof event.text === "string") {
          full += event.text;
          options.onDelta?.(event.text);
        } else if (event.type === "done") {
          doneText = typeof event.text === "string" ? event.text : full;
        } else if (event.type === "error") {
          throw new Error(
            event.error ?? "Something went wrong. Please try again.",
          );
        }
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* already closed */
    }
  }
  if (doneText === null && !full) {
    throw new Error("The connection ended before the writing finished. Please try again.");
  }
  return doneText ?? full;
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
