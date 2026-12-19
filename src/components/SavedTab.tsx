"use client";

import type { SavedCheck, SavedDetect, SavedEmail, SavedRewrite } from "@/lib/types";

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function preview(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export default function SavedTab({
  checks,
  emails,
  detects,
  rewrites,
  onRestoreCheck,
  onRestoreEmail,
  onRestoreDetect,
  onRestoreRewrite,
  onDeleteCheck,
  onDeleteEmail,
  onDeleteDetect,
  onDeleteRewrite,
  onClearAll,
}: {
  checks: SavedCheck[];
  emails: SavedEmail[];
  detects: SavedDetect[];
  rewrites: SavedRewrite[];
  onRestoreCheck: (check: SavedCheck) => void;
  onRestoreEmail: (email: SavedEmail) => void;
  onRestoreDetect: (detect: SavedDetect) => void;
  onRestoreRewrite: (item: SavedRewrite) => void;
  onDeleteCheck: (id: string) => void;
  onDeleteEmail: (id: string) => void;
  onDeleteDetect: (id: string) => void;
  onDeleteRewrite: (id: string) => void;
  onClearAll: () => void;
}) {
  const empty =
    checks.length === 0 && emails.length === 0 && detects.length === 0 && rewrites.length === 0;

  return (
    <div className="space-y-4">
      <section className="glass-card rounded-[28px] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Saved</h2>
          {!empty && (
            <button
              type="button"
              onClick={onClearAll}
              className="btn-glass btn-glass-danger px-3.5 py-1.5 text-sm font-semibold text-red-600 dark:text-red-400"
            >
              Clear all
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Saved only in this browser, on this device.
        </p>

        {empty && (
          <p className="mt-4 text-neutral-600 dark:text-neutral-300">
            Nothing saved yet. Check some text, rewrite or translate, write an email, or run an AI detection, and it will
            appear here.
          </p>
        )}

        {checks.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Past checks
            </h3>
            <ul className="mt-2 space-y-2">
              {checks.map((check) => (
                <li
                  key={check.id}
                  className="glass-row rounded-2xl p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className="chip-glass flex h-10 w-10 shrink-0 items-center justify-center text-sm"
                    >
                      ✓
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestoreCheck(check)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate font-medium">
                        {preview(check.text)}
                      </span>
                      <span className="mt-0.5 block text-xs text-neutral-400 dark:text-neutral-500">
                        {formatDate(check.createdAt)} · Score{" "}
                        {check.result.scores.overall} ·{" "}
                        {check.result.issues.length} fixes · Tone:{" "}
                        {check.result.tone} ·{" "}
                        {check.result.source === "basic"
                          ? "Free basic"
                          : "AI"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCheck(check.id)}
                      aria-label="Delete this check"
                      className="btn-glass btn-glass-danger flex h-9 w-9 shrink-0 items-center justify-center text-sm text-red-500 dark:text-red-400"
                    >
                      🗑️
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {emails.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Saved emails
            </h3>
            <ul className="mt-2 space-y-2">
              {emails.map((email) => (
                <li
                  key={email.id}
                  className="glass-row rounded-2xl p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className="chip-glass flex h-10 w-10 shrink-0 items-center justify-center text-sm"
                    >
                      ✉️
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestoreEmail(email)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate font-medium">
                        {email.result.subject}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-neutral-500 dark:text-neutral-400">
                        {preview(email.result.body)}
                      </span>
                      <span className="mt-0.5 block text-xs text-neutral-400 dark:text-neutral-500">
                        {formatDate(email.createdAt)} · {email.emailType}
                        {email.to ? ` · For: ${email.to}` : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEmail(email.id)}
                      aria-label="Delete this email"
                      className="btn-glass btn-glass-danger flex h-9 w-9 shrink-0 items-center justify-center text-sm text-red-500 dark:text-red-400"
                    >
                      🗑️
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {detects.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              AI detections (estimates)
            </h3>
            <ul className="mt-2 space-y-2">
              {detects.map((detect) => (
                <li
                  key={detect.id}
                  className="glass-row rounded-2xl p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className="chip-glass flex h-10 w-10 shrink-0 items-center justify-center text-sm"
                    >
                      ◎
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestoreDetect(detect)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate font-medium">
                        {preview(detect.text)}
                      </span>
                      <span className="mt-0.5 block text-xs text-neutral-400 dark:text-neutral-500">
                        {formatDate(detect.createdAt)} ·{" "}
                        {detect.result.aiProbability}% likely AI ·{" "}
                        {detect.result.verdict} · Confidence:{" "}
                        {detect.result.confidence}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDetect(detect.id)}
                      aria-label="Delete this detection"
                      className="btn-glass btn-glass-danger flex h-9 w-9 shrink-0 items-center justify-center text-sm text-red-500 dark:text-red-400"
                    >
                      🗑️
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {rewrites.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Rewrites &amp; translations
            </h3>
            <ul className="mt-2 space-y-2">
              {rewrites.map((item) => (
                <li
                  key={item.id}
                  className="glass-row rounded-2xl p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className="chip-glass flex h-10 w-10 shrink-0 items-center justify-center text-sm"
                    >
                      ✎
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestoreRewrite(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate font-medium">
                        {preview(item.resultText)}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-neutral-500 dark:text-neutral-400">
                        {preview(item.text)}
                      </span>
                      <span className="mt-0.5 block text-xs text-neutral-400 dark:text-neutral-500">
                        {formatDate(item.createdAt)} ·{" "}
                        {item.kind === "translate" ? "Translate" : "Rewrite"}{" "}
                        {item.label}
                        {item.detectedLanguage
                          ? ` · from ${item.detectedLanguage}`
                          : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRewrite(item.id)}
                      aria-label="Delete this rewrite or translation"
                      className="btn-glass btn-glass-danger flex h-9 w-9 shrink-0 items-center justify-center text-sm text-red-500 dark:text-red-400"
                    >
                      🗑️
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
