"use client";

import { useEffect, useRef, useState } from "react";
import ClearButton from "./ClearButton";
import CopyButton from "./CopyButton";
import KeyBanner from "./KeyBanner";
import { newId, streamEmail } from "@/lib/api-client";
import { parseEmailText, type PartialEmail } from "@/lib/email-stream";
import type { EmailResult, SavedEmail } from "@/lib/types";

const EMAIL_TYPES = [
  "General",
  "Job application",
  "Ask for help",
  "Thank you",
  "Complaint",
  "Follow-up",
  "Meeting request",
  "Apology",
  "Ask for information",
];

const TONES = ["Professional", "Friendly", "Formal", "Short and direct"];

export default function EmailTab({
  onSave,
  restore,
  hasKey,
  onOpenSettings,
}: {
  onSave: (email: SavedEmail) => void;
  restore: { email: SavedEmail; nonce: number } | null;
  hasKey: boolean;
  onOpenSettings: () => void;
}) {
  const [emailType, setEmailType] = useState(
    restore?.email.emailType ?? "General",
  );
  const [tone, setTone] = useState(restore?.email.tone ?? "Professional");
  const [to, setTo] = useState(restore?.email.to ?? "");
  const [senderName, setSenderName] = useState("");
  const [idea, setIdea] = useState(restore?.email.idea ?? "");
  const [result, setResult] = useState<EmailResult | null>(
    restore?.email.result ?? null,
  );
  const [subject, setSubject] = useState(
    restore?.email.result.subject ?? "",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [partial, setPartial] = useState<PartialEmail | null>(null);
  const [phase, setPhase] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const rawRef = useRef("");
  // Set when Clear (not Cancel) aborts a stream, so the abort does not
  // leave a "Cancelled" error on the freshly cleared screen.
  const clearingRef = useRef(false);

  useEffect(() => {
    if (!loading) return;
    const started = Date.now();
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      250,
    );
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function generate() {
    if (!idea.trim()) {
      setError("Please write your idea in simple words first.");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    clearingRef.current = false;
    rawRef.current = "";
    setLoading(true);
    setError("");
    setResult(null);
    setPartial(null);
    setElapsed(0);
    setPhase("Connecting…");
    try {
      const data = await streamEmail(
        { emailType, tone, to, senderName, idea },
        {
          signal: controller.signal,
          onDelta: (text) => {
            if (abortRef.current !== controller) return;
            rawRef.current += text;
            setPartial(parseEmailText(rawRef.current));
            setPhase("Writing your email…");
          },
          onStatus: () => {
            if (abortRef.current === controller) {
              setPhase("Still writing your email…");
            }
          },
        },
      );
      setPhase("Finishing…");
      setResult(data);
      setSubject(data.subject);
      setPartial(null);
      onSave({
        id: newId(),
        createdAt: Date.now(),
        emailType,
        tone,
        to,
        idea,
        result: data,
      });
    } catch (err) {
      setPartial(null);
      if (err instanceof Error && err.name === "AbortError") {
        if (!clearingRef.current) {
          setError("Cancelled. No email was saved.");
        }
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
        setPhase("");
      }
    }
  }

  function cancel() {
    abortRef.current?.abort();
  }

  // One-tap fresh start: cancels any stream, clears every field and the
  // generated email, resets type/tone to defaults. Saved emails in the
  // Saved tab are never touched.
  function clearAll() {
    clearingRef.current = true;
    abortRef.current?.abort();
    abortRef.current = null;
    rawRef.current = "";
    setLoading(false);
    setPhase("");
    setElapsed(0);
    setEmailType("General");
    setTone("Professional");
    setTo("");
    setSenderName("");
    setIdea("");
    setResult(null);
    setSubject("");
    setPartial(null);
    setError("");
  }
  const hasContent = Boolean(
    to ||
      senderName ||
      idea ||
      result ||
      partial ||
      error ||
      loading ||
      emailType !== "General" ||
      tone !== "Professional",
  );

  const inputClass =
    "w-full glass-input rounded-2xl border px-3 py-2.5 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900";
  const labelClass =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400";

  return (
    <div className="space-y-4">
      {!hasKey && <KeyBanner onOpenSettings={onOpenSettings} />}
      <section className="glass-card rounded-[28px] p-4 sm:p-5">
        <h2 className="tab-title">Write an email</h2>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
          Write your idea in simple words. The AI will make it professional.
        </p>

        <div className="mt-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="w-[74px] shrink-0 text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
              Type
            </span>
            <div className="chip-scroll min-w-0 flex-1" role="group" aria-label="Email type">
              {EMAIL_TYPES.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={emailType === o}
                  onClick={() => setEmailType(o)}
                  className={`goal-chip ${emailType === o ? "goal-chip-active" : ""}`}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-[74px] shrink-0 text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
              Tone
            </span>
            <div className="chip-scroll min-w-0 flex-1" role="group" aria-label="Tone">
              {TONES.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={tone === o}
                  onClick={() => setTone(o)}
                  className={`goal-chip ${tone === o ? "goal-chip-active" : ""}`}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Who is it for? (optional)</span>
            <input
              className={inputClass}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="e.g. my manager, Mr. Smith, HR team"
            />
          </label>
          <label className="block">
            <span className={labelClass}>Your name (optional)</span>
            <input
              className={inputClass}
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="e.g. Ahmed"
            />
          </label>
        </div>

        <label className="mt-3 block">
          <span className={labelClass}>Your idea in simple words</span>
          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={5}
            maxLength={4000}
            placeholder="e.g. I want one day off next Friday because I have a doctor appointment. I will finish my work before."
            className="w-full resize-y glass-input rounded-2xl border p-3 leading-relaxed outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900"
          />
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void generate()}
            disabled={loading}
            className={`btn-glass btn-glass-primary inline-flex h-[52px] min-w-0 flex-1 items-center justify-center px-6 font-bold sm:flex-none ${loading ? "btn-loading" : ""}`}
          >
            {loading ? "Writing…" : "Write my email"}
          </button>
          <ClearButton
            onClick={clearAll}
            disabled={!hasContent}
            label="Clear all email fields and result"
          />
          {loading && (
            <button
              type="button"
              onClick={cancel}
              className="btn-glass btn-glass-danger inline-flex h-12 items-center justify-center px-5 font-semibold text-red-600 dark:text-red-400"
            >
              Cancel
            </button>
          )}
        </div>

        {loading && (
          <div
            className="mt-4 rounded-2xl bg-orange-50 dark:bg-orange-950/60 p-3"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-2.5 text-sm font-medium text-orange-800 dark:text-orange-200">
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-orange-300 border-t-orange-600 dark:border-orange-800 dark:border-t-orange-300" />
              <span>{phase || "Writing your email…"}</span>
              <span className="ml-auto tabular-nums text-orange-600 dark:text-orange-400">
                {elapsed}s
              </span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-orange-100 dark:bg-orange-900">
              <div
                className="h-full animate-pulse rounded-full bg-orange-500 transition-all duration-500"
                style={{
                  width: `${partial?.startedBody ? 85 : Math.min(70, 12 + elapsed * 4)}%`,
                }}
              />
            </div>
            {elapsed >= 15 && !partial?.startedBody && (
              <p className="mt-2 text-xs text-orange-700 dark:text-orange-300">
                Thinking models and free models can take a little while.
                Your email will appear below as it is written.
              </p>
            )}
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </section>

      {loading && partial && (partial.subject || partial.body) && (
        <section className="glass-card rounded-[28px] p-4 sm:p-5">
          <p className={labelClass}>Subject</p>
          <p className="text-lg font-bold">
            {partial.subject || "Writing subject…"}
          </p>
          <hr className="my-4 border-stone-100 dark:border-stone-800" />
          <p className="whitespace-pre-wrap leading-relaxed">
            {partial.body}
            <span className="animate-pulse text-orange-500"> ▍</span>
          </p>
        </section>
      )}

      {result && (
        <section className="glass-card rounded-[28px] p-4 sm:p-5">
          <p className={labelClass}>Subject</p>
          <p className="text-lg font-bold">{subject}</p>
          {result.alternativeSubjects.length > 0 && (
            <div className="mt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500">
                Other subject ideas — tap to use
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[result.subject, ...result.alternativeSubjects]
                  .filter((s, i, arr) => arr.indexOf(s) === i)
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubject(s)}
                      className={`chip-glass max-w-full truncate px-3 py-1.5 text-sm ${
                        subject === s
                          ? "chip-glass-active font-semibold"
                          : "text-stone-700 dark:text-stone-200"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
              </div>
            </div>
          )}

          <hr className="my-4 border-stone-100 dark:border-stone-800" />
          <p className="whitespace-pre-wrap leading-relaxed">{result.body}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton
              text={`Subject: ${subject}\n\n${result.body}`}
              label="Copy full email"
            />
            <CopyButton text={subject} label="Copy subject" />
            <CopyButton text={result.body} label="Copy body" />
          </div>
        </section>
      )}
    </div>
  );
}
