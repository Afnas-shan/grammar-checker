"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ClearButton from "./ClearButton";
import CopyButton from "./CopyButton";
import DictionaryModal from "./DictionaryModal";
import ScoreBars from "./ScoreBars";
import { newId, postJson, streamText } from "@/lib/api-client";
import {
  CONTEXT_HINTS,
  detectWritingContext,
  runBasicCheck,
} from "@/lib/basic-check";
import { formatReadingTime, getTextStats } from "@/lib/stats";
import type { CheckResult, SavedCheck, WritingGoals } from "@/lib/types";

const EXAMPLE =
  "i has went to the market yesterday and buyed alot of fresh vegtables. the seller was very freindly but the prices was more higher then last week, so i only bought few things for dinner.";

const AUDIENCES = ["General", "Knowledgeable", "Expert"];
const FORMALITIES = ["Informal", "Neutral", "Formal"];
const DOMAINS = [
  "General",
  "Academic",
  "Business",
  "Email",
  "Creative",
  "Technical",
];

type View = "corrected" | "formal" | "friendly" | "concise";
const VIEWS: Array<[View, string]> = [
  ["corrected", "Corrected"],
  ["formal", "Formal"],
  ["friendly", "Friendly"],
  ["concise", "Concise"],
];

export default function CheckTab({
  onSave,
  restore,
  incomingText,
  hasKey,
  onOpenSettings,
}: {
  onSave: (check: SavedCheck) => void;
  restore: { check: SavedCheck; nonce: number } | null;
  incomingText?: string;
  hasKey: boolean;
  onOpenSettings: () => void;
}) {
  const [text, setText] = useState(restore?.check.text ?? incomingText ?? "");
  const [goals, setGoals] = useState<WritingGoals>(
    restore?.check.goals ?? {
      audience: "General",
      formality: "Neutral",
      domain: "General",
    },
  );
  const [result, setResult] = useState<CheckResult | null>(
    restore?.check.result ?? null,
  );
  const [view, setView] = useState<View>("corrected");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [autoCheck, setAutoCheck] = useState(false);
  const [dictWord, setDictWord] = useState<string | null>(null);
  const [continuation, setContinuation] = useState("");
  const [completing, setCompleting] = useState(false);
  const [completeSeconds, setCompleteSeconds] = useState(0);
  const lastCheckedRef = useRef(restore?.check.text ?? incomingText ?? "");
  const requestRef = useRef(0);
  const completeAbortRef = useRef<AbortController | null>(null);

  const stats = useMemo(() => getTextStats(text), [text]);
  const context = useMemo(
    () => (stats.words >= 3 ? detectWritingContext(text) : null),
    [text, stats.words],
  );

  // Elapsed timer while the AI is continuing the writing.
  useEffect(() => {
    if (!completing) return;
    const started = Date.now();
    const timer = setInterval(
      () => setCompleteSeconds(Math.floor((Date.now() - started) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [completing]);

  const runCheck = useCallback(
    async (textToCheck: string, goalsToUse: WritingGoals) => {
      const trimmed = textToCheck.trim();
      if (!trimmed) {
        setError("Please write or paste some text first.");
        return;
      }
      if (!hasKey) {
        setError(
          "AI check needs your free AI key in Settings. The Free basic check works now, with no key.",
        );
        return;
      }
      const requestId = ++requestRef.current;
      setLoading(true);
      setError("");
      try {
        const data = await postJson<CheckResult>("/api/check", {
          text: textToCheck,
          goals: goalsToUse,
          context: detectWritingContext(textToCheck),
        });
        if (requestRef.current !== requestId) return;
        lastCheckedRef.current = textToCheck;
        setResult(data);
        setView("corrected");
        onSave({
          id: newId(),
          createdAt: Date.now(),
          text: textToCheck,
          goals: goalsToUse,
          result: data,
        });
      } catch (err) {
        if (requestRef.current !== requestId) return;
        setError(
          err instanceof Error ? err.message : "Something went wrong.",
        );
      } finally {
        if (requestRef.current === requestId) setLoading(false);
      }
    },
    [onSave, hasKey],
  );

  // Free basic check: instant, on-device, no API key or limit.
  function runFreeBasicCheck() {
    if (!text.trim()) {
      setError("Please write or paste some text first.");
      return;
    }
    requestRef.current++;
    setLoading(false);
    setError("");
    const outcome = runBasicCheck(text);
    lastCheckedRef.current = text;
    setResult(outcome.result);
    setView("corrected");
    onSave({
      id: newId(),
      createdAt: Date.now(),
      text,
      goals,
      result: outcome.result,
    });
  }

  // Continue writing: AI autocomplete, streamed as it is written.
  async function runContinue() {
    if (!text.trim()) {
      setError("Write a few words first, then tap Continue.");
      return;
    }
    if (!hasKey) {
      setError(
        "Continue writing needs your free AI key in Settings. The Free basic check works now, with no key.",
      );
      return;
    }
    completeAbortRef.current?.abort();
    const abort = new AbortController();
    completeAbortRef.current = abort;
    setCompleteSeconds(0);
    setCompleting(true);
    setContinuation("");
    setError("");
    try {
      const full = await streamText(
        "/api/complete",
        { text, context: context ?? detectWritingContext(text) },
        {
          signal: abort.signal,
          onDelta: (delta) =>
            setContinuation((prev) => (prev + delta).slice(0, 6000)),
        },
      );
      if (!abort.signal.aborted) setContinuation(full);
    } catch (err) {
      if (abort.signal.aborted) return;
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      if (completeAbortRef.current === abort) {
        completeAbortRef.current = null;
        setCompleting(false);
      }
    }
  }

  function insertContinuation() {
    const addition = continuation.trim();
    if (!addition) return;
    setText((prev) => {
      if (!prev) return addition;
      if (/[\s]$/.test(prev) || /^[,.!?;:]/.test(addition)) {
        return prev + addition;
      }
      return `${prev} ${addition}`;
    });
    setContinuation("");
  }

  // Auto-check: wait until the user stops typing.
  useEffect(() => {
    if (!autoCheck || !hasKey) return;
    if (!text.trim() || text === lastCheckedRef.current) return;
    const timer = setTimeout(() => {
      void runCheck(text, goals);
    }, 1800);
    return () => clearTimeout(timer);
  }, [autoCheck, hasKey, text, goals, runCheck]);

  // One-tap fresh start: clears text/result/error and ignores any
  // in-flight check. Writing goals and auto-check preference are kept,
  // and saved history is never touched.
  function clearAll() {
    requestRef.current++;
    completeAbortRef.current?.abort();
    completeAbortRef.current = null;
    setCompleting(false);
    setContinuation("");
    setLoading(false);
    setText("");
    setResult(null);
    setView("corrected");
    setError("");
    setDictWord(null);
    lastCheckedRef.current = "";
  }
  const hasContent = Boolean(text || result || error || loading || continuation || completing);

  const displayedText = result
    ? view === "corrected"
      ? result.correctedText
      : result.rewrites[view]
    : "";

  function renderClickableText(value: string) {
    return value.split(/(\s+)/).map((token, i) => {
      const word = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, "");
      if (!word || !/\p{L}/u.test(word)) {
        return <span key={i}>{token}</span>;
      }
      const prefix = token.slice(0, token.indexOf(word));
      const suffix = token.slice(token.indexOf(word) + word.length);
      return (
        <span key={i}>
          {prefix}
          <button
            type="button"
            onClick={() => setDictWord(word)}
            className="rounded px-0.5 underline decoration-emerald-300 decoration-dotted underline-offset-4"
            title={`Tap for dictionary: ${word}`}
          >
            {word}
          </button>
          {suffix}
        </span>
      );
    });
  }

  const selectClass =
    "w-full glass-input rounded-2xl border px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900";

  return (
    <div className="space-y-4">
      {/* Compact hero strip — reference-style frosted panel, slim so
          the textarea stays reachable without much scrolling. */}
      <section className="glass-hero relative overflow-hidden rounded-[28px] px-4 py-3.5">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-emerald-700 dark:text-amber-200/90">
              <span className="accent-dot bg-amber-400 text-amber-400" aria-hidden="true" />
              Writing studio
            </p>
            <h2 className="mt-0.5 truncate text-[19px] font-extrabold sm:text-xl leading-tight tracking-tight">
              Write clearly, beautifully.
            </h2>
            <p className="mt-0.5 truncate text-xs text-neutral-600 dark:text-neutral-300">
              Free basic check · AI for depth
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.svg"
            alt=""
            width={52}
            height={52}
            className="h-[52px] w-[52px] shrink-0 rounded-2xl object-cover shadow-lg ring-1 ring-white/50 dark:ring-white/25"
          />
        </div>
      </section>
      {!hasKey && (
        <section className="glass-card-accent rounded-[28px] p-4 sm:p-5">
          <h2 className="font-bold text-emerald-900 dark:text-emerald-100">
            Free basic check works now — no key needed
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-emerald-800 dark:text-emerald-200">
            Tap <strong>Basic check · FREE</strong> for instant fixes. For
            deep AI corrections, add a free key (Gemini, Groq or
            OpenRouter) in Settings.
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="btn-glass btn-glass-primary mt-2.5 inline-flex h-11 items-center justify-center px-5 font-bold"
          >
            Open Settings
          </button>
        </section>
      )}
      <section className="glass-card rounded-[28px] p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Audience
            </span>
            <select
              className={selectClass}
              value={goals.audience}
              onChange={(e) =>
                setGoals({ ...goals, audience: e.target.value })
              }
            >
              {AUDIENCES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Formality
            </span>
            <select
              className={selectClass}
              value={goals.formality}
              onChange={(e) =>
                setGoals({ ...goals, formality: e.target.value })
              }
            >
              {FORMALITIES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Domain
            </span>
            <select
              className={selectClass}
              value={goals.domain}
              onChange={(e) => setGoals({ ...goals, domain: e.target.value })}
            >
              {DOMAINS.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 block">
          <span className="sr-only">Text to check</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            maxLength={8000}
            placeholder="Type or paste your text here, in any language…"
            className="w-full resize-y glass-input rounded-2xl border p-3 leading-relaxed outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900"
          />
        </label>

        <div className="glass-stats mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-3 py-2 text-sm text-neutral-500 dark:text-neutral-400">
          <span className="flex items-center gap-1.5">
            <span className="accent-dot bg-emerald-400 text-emerald-400" aria-hidden="true" />
            <strong className="font-bold text-neutral-800 dark:text-neutral-100">{stats.words}</strong> words
          </span>
          <span className="flex items-center gap-1.5">
            <span className="accent-dot bg-amber-400 text-amber-400" aria-hidden="true" />
            <strong className="font-bold text-neutral-800 dark:text-neutral-100">{stats.sentences}</strong> sentences
          </span>
          <span className="flex items-center gap-1.5">
            <span className="accent-dot bg-teal-300 text-teal-300" aria-hidden="true" />
            <strong className="font-bold text-neutral-800 dark:text-neutral-100">{stats.characters}</strong> chars
          </span>
          {context && (
            <span
              className="chip-glass px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
              title={CONTEXT_HINTS[context]}
            >
              {context} writing
            </span>
          )}
          <label className="ml-auto flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={autoCheck}
              onChange={(e) => setAutoCheck(e.target.checked)}
              className="glass-switch"
            />
            Auto-check
          </label>
        </div>

        <div className="mt-3 space-y-2">
          <div className="liquid-pair grid grid-cols-2 gap-2">
            <span className="liquid-merge" aria-hidden="true">
              <i />
              <i />
            </span>
            <button
              type="button"
              onClick={() => void runCheck(text, goals)}
              disabled={loading}
              className={`btn-glass inline-flex h-[52px] min-w-0 items-center justify-center gap-1.5 px-2 text-sm font-bold sm:px-3 sm:text-[15px] ${
                hasKey
                  ? "btn-glass-primary"
                  : "text-neutral-700 dark:text-neutral-200"
              } ${loading ? "btn-loading" : ""}`}
            >
              <span className="truncate">
                {loading
                  ? "AI checking…"
                  : hasKey
                    ? "✨ AI check"
                    : "AI check · key"}
              </span>
            </button>
            <button
              type="button"
              onClick={runFreeBasicCheck}
              className={`btn-glass inline-flex h-[52px] min-w-0 items-center justify-center gap-1.5 px-2 text-sm font-bold sm:px-3 sm:text-[15px] ${
                hasKey
                  ? "btn-glass-accent text-emerald-800 dark:text-emerald-200"
                  : "btn-glass-primary"
              }`}
            >
              <span className="truncate">Basic check</span>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide ${
                  hasKey
                    ? "bg-emerald-600/15 text-emerald-800 dark:bg-emerald-300/20 dark:text-emerald-100"
                    : "bg-white/25 text-white dark:bg-emerald-950/10 dark:text-emerald-950"
                }`}
              >
                FREE
              </span>
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void runContinue()}
              disabled={completing}
              className={`btn-glass inline-flex h-12 min-w-0 flex-1 items-center justify-center px-3 text-sm font-semibold text-neutral-700 dark:text-neutral-200 ${
                completing ? "btn-loading" : ""
              }`}
            >
              <span className="truncate">
                {completing ? "Writing…" : "✨ Continue"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setText(EXAMPLE)}
              className="btn-glass inline-flex h-12 min-w-0 flex-1 items-center justify-center px-3 text-sm font-semibold text-neutral-700 dark:text-neutral-200"
            >
              <span className="truncate">Try example</span>
            </button>
            <ClearButton onClick={clearAll} disabled={!hasContent} />
          </div>
        </div>
        <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
          Free basic check is instant, on your phone, no key or limit.
          AI check and Continue use your own key for deep corrections.
        </p>

        {error && (
          <p className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </section>

      {(continuation || completing) && (
        <section className="glass-card rounded-[28px] p-4 sm:p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            ✨ Continue writing
            {completing && (
              <span className="ml-2 font-medium normal-case text-neutral-400 dark:text-neutral-500">
                Writing… {completeSeconds}s
              </span>
            )}
          </h2>
          {completing && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-emerald-500" />
            </div>
          )}
          <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed">
            {continuation}
            {completing && <span className="animate-pulse">▍</span>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={insertContinuation}
              disabled={completing || !continuation.trim()}
              className="btn-glass btn-glass-primary px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              Insert
            </button>
            <CopyButton text={continuation.trim()} label="Copy" />
            <button
              type="button"
              onClick={() => void runContinue()}
              disabled={completing}
              className="btn-glass px-4 py-2 text-sm font-semibold text-neutral-700 dark:text-neutral-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              ↻ Regenerate
            </button>
            <button
              type="button"
              onClick={() => {
                completeAbortRef.current?.abort();
                setCompleting(false);
                setContinuation("");
              }}
              className="btn-glass px-4 py-2 text-sm font-semibold text-neutral-700 dark:text-neutral-200"
            >
              Discard
            </button>
          </div>
        </section>
      )}

      {result && (
        <>
          <section className="glass-card rounded-[28px] p-4 sm:p-5">
            <ScoreBars scores={result.scores} />
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <span className="btn-glass btn-glass-primary inline-flex items-center px-3 py-1 font-semibold">
                {result.source === "basic"
                  ? "Free basic check · on your phone"
                  : "✨ AI check"}
              </span>
              {result.context && (
                <span className="chip-glass px-3 py-1 text-neutral-700 dark:text-neutral-200">
                  {result.context} writing
                </span>
              )}
              <span className="chip-glass px-3 py-1 font-medium text-emerald-800 dark:text-emerald-200">
                Tone: {result.tone}
              </span>
              <span className="chip-glass px-3 py-1 text-neutral-700 dark:text-neutral-200">
                {result.issues.length}{" "}
                {result.issues.length === 1 ? "fix" : "fixes"}
              </span>
              <span className="chip-glass px-3 py-1 text-neutral-700 dark:text-neutral-200">
                Readability: {stats.readabilityLabel}
                {stats.readability !== null ? ` (${stats.readability})` : ""}
              </span>
              <span className="chip-glass px-3 py-1 text-neutral-700 dark:text-neutral-200">
                Reading time: {formatReadingTime(stats.readingTimeSeconds)}
              </span>
            </div>
            {result.source === "basic" && (
              <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
                Basic check catches everyday spelling and grammar mistakes
                for free. Add a free AI key in Settings for deep,
                context-aware corrections.
              </p>
            )}
          </section>

          <section className="glass-card rounded-[28px] p-4 sm:p-5">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Text versions">
              {VIEWS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={view === key}
                  onClick={() => setView(key)}
                  className={`chip-glass px-3.5 py-1.5 text-sm font-semibold ${
                    view === key
                      ? "chip-glass-active"
                      : "text-neutral-700 dark:text-neutral-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed">
              {renderClickableText(displayedText)}
            </p>
            <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500">
              {hasKey
                ? "Tip: tap any word to see its meaning."
                : "Tip: dictionary meanings need a free AI key in Settings."}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setText(displayedText)}
                className="btn-glass btn-glass-primary px-4 py-2 text-sm font-semibold text-white"
              >
                Use this text
              </button>
              <CopyButton text={displayedText} label="Copy text" />
            </div>
          </section>

          <section className="glass-card rounded-[28px] p-4 sm:p-5">
            <h2 className="text-lg font-bold">
              Fixes explained{" "}
              <span className="text-sm font-medium text-neutral-400 dark:text-neutral-500">
                ({result.issues.length})
              </span>
            </h2>
            {result.issues.length === 0 ? (
              <p className="mt-2 text-neutral-600 dark:text-neutral-300">
                No problems found. Your text looks good!
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {result.issues.map((issue, i) => (
                  <li
                    key={i}
                    className="glass-row rounded-2xl p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="rounded-full bg-red-100 dark:bg-red-900 px-2 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300">
                        {issue.category}
                      </span>
                      <span className="text-red-700 dark:text-red-300 line-through">
                        {issue.original}
                      </span>
                      <span aria-hidden="true">→</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {issue.replacement}
                      </span>
                    </div>
                    {issue.explanation && (
                      <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">
                        {issue.explanation}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {dictWord && (
        <DictionaryModal
          word={dictWord}
          context={displayedText}
          onClose={() => setDictWord(null)}
        />
      )}
    </div>
  );
}
