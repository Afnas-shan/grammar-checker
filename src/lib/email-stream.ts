import type { EmailResult } from "./types";

/**
 * Parser for the streamed email format. The model is asked for:
 *
 *   Subject: ...
 *   Alternative subject: ...
 *   Alternative subject: ...
 *   ---
 *   <email body>
 *
 * Plain delimited text streams cleanly (the body can be shown as it
 * arrives, with no JSON escaping to undo). The parser also accepts a
 * JSON object, in case a model ignores the format, and plain text with
 * no headers at all (treated as the body). It is used for both partial
 * (still streaming) and final text.
 */

export interface PartialEmail {
  subject: string;
  alternativeSubjects: string[];
  body: string;
  /** True once body text has started arriving. */
  startedBody: boolean;
}

const SUBJECT_RE = /^\s*(?:\*\*)?subject(?:\*\*)?\s*:\s*(.*)$/i;
const ALT_RE =
  /^\s*(?:\*\*)?(?:alternative subject|alt subject|other subject)(?:\*\*)?\s*:\s*(.*)$/i;
const SEPARATOR_RE = /^\s*-{3,}\s*$/;
const BODY_LABEL_RE = /^\s*(?:\*\*)?body(?:\*\*)?\s*:\s*(.*)$/i;

function cleanSubject(value: string): string {
  return value
    .trim()
    .replace(/^\*\*(.*)\*\*$/, "$1")
    .replace(/^["“](.*)["”]$/, "$1")
    .trim();
}

/** Decode a JSON string value that may still be incomplete (streaming). */
function decodePartialJsonString(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') break; // closing quote: string is complete
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (next === undefined) break; // escape split across chunks; wait
    if (next === "u") {
      const hex = raw.slice(i + 2, i + 6);
      if (hex.length < 4) break; // \uXXXX split across chunks; wait
      const code = Number.parseInt(hex, 16);
      if (!Number.isNaN(code)) out += String.fromCharCode(code);
      i += 5;
      continue;
    }
    const escapes: Record<string, string> = {
      n: "\n",
      t: "\t",
      r: "\r",
      b: "\b",
      f: "\f",
      "/": "/",
      "\\": "\\",
      '"': '"',
    };
    out += escapes[next] ?? next;
    i++;
  }
  return out;
}

function jsonField(raw: string, field: string): string | null {
  const match = raw.match(
    new RegExp(`"${field}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`),
  );
  return match ? decodePartialJsonString(match[1]) : null;
}

function parseJsonEmail(raw: string): PartialEmail | null {
  const subject = jsonField(raw, "subject");
  const body = jsonField(raw, "body");
  if (subject === null && body === null) return null;
  const alternatives: string[] = [];
  const altArray = raw.match(/"alternativeSubjects"\s*:\s*\[([\s\S]*?)(?:\]|$)/);
  if (altArray) {
    for (const m of altArray[1].matchAll(/"((?:\\.|[^"\\])*)"/g)) {
      const value = cleanSubject(decodePartialJsonString(m[1]));
      if (value) alternatives.push(value);
    }
  }
  return {
    subject: cleanSubject(subject ?? ""),
    alternativeSubjects: alternatives.slice(0, 4),
    body: body ?? "",
    startedBody: Boolean(body),
  };
}

export function parseEmailText(rawInput: string): PartialEmail {
  let raw = rawInput.replace(/^\uFEFF/, "");
  // Strip a markdown code fence if the model wrapped the answer.
  raw = raw.replace(/^\s*```[a-z]*\s*\n?/i, "");
  const trimmed = raw.trimStart();
  if (trimmed.startsWith("{")) {
    const parsed = parseJsonEmail(trimmed);
    if (parsed) return parsed;
  }

  const lines = raw.split("\n");
  let subject = "";
  const alternativeSubjects: string[] = [];
  const bodyLines: string[] = [];
  let inBody = false;
  let sawHeader = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inBody) {
      const subjectMatch = line.match(SUBJECT_RE);
      const altMatch = line.match(ALT_RE);
      const bodyMatch = line.match(BODY_LABEL_RE);
      if (subjectMatch && !subject) {
        subject = cleanSubject(subjectMatch[1]);
        sawHeader = true;
        continue;
      }
      if (altMatch) {
        const value = cleanSubject(altMatch[1]);
        if (value) alternativeSubjects.push(value);
        sawHeader = true;
        continue;
      }
      if (SEPARATOR_RE.test(line) && sawHeader) {
        inBody = true;
        continue;
      }
      if (sawHeader && /^\s*-{1,2}\s*$/.test(line)) {
        continue; // separator still streaming in ("-" / "--")
      }
      if (bodyMatch && sawHeader) {
        inBody = true;
        if (bodyMatch[1].trim()) bodyLines.push(bodyMatch[1]);
        continue;
      }
      if (sawHeader && line.trim() === "") {
        // Blank line after headers: body starts at the next text line,
        // unless more header lines follow (handled by peeking).
        const rest = lines.slice(i + 1);
        const nextText = rest.find((l) => l.trim() !== "");
        if (
          nextText !== undefined &&
          !SUBJECT_RE.test(nextText) &&
          !ALT_RE.test(nextText) &&
          !SEPARATOR_RE.test(nextText)
        ) {
          inBody = true;
        }
        continue;
      }
      if (sawHeader && line.trim() !== "") {
        // Header block ended without a separator.
        inBody = true;
        bodyLines.push(line);
        continue;
      }
      if (!sawHeader) {
        // No headers (yet). While streaming, the first line may still
        // become "Subject: ..." — don't flash it as body text.
        const soFar = lines.slice(0, i + 1).join("\n").trim();
        if (
          i === lines.length - 1 &&
          soFar.length < 30 &&
          "subject:".startsWith(soFar.toLowerCase().replace(/\*/g, ""))
        ) {
          continue;
        }
        if (line.trim() === "" && bodyLines.length === 0) continue;
        inBody = true;
        bodyLines.push(line);
        continue;
      }
      continue;
    }
    bodyLines.push(line);
  }

  // Drop a trailing code fence from the body.
  while (
    bodyLines.length > 0 &&
    /^\s*```\s*$/.test(bodyLines[bodyLines.length - 1])
  ) {
    bodyLines.pop();
  }

  const body = bodyLines.join("\n").replace(/^\n+/, "");
  return {
    subject,
    alternativeSubjects: alternativeSubjects
      .filter((s, i, arr) => s && s !== subject && arr.indexOf(s) === i)
      .slice(0, 4),
    body,
    startedBody: body.trim().length > 0,
  };
}

export function toEmailResult(partial: PartialEmail): EmailResult {
  return {
    subject: partial.subject.trim() || "Email",
    alternativeSubjects: partial.alternativeSubjects.slice(0, 4),
    body: partial.body.trim(),
  };
}
