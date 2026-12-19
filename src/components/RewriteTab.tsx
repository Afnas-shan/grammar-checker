"use client";

import { useRef, useState } from "react";
import ClearButton from "./ClearButton";
import CopyButton from "./CopyButton";
import KeyBanner from "./KeyBanner";
import { newId, postJson } from "@/lib/api-client";
import { getTextStats } from "@/lib/stats";
import type {
  RewriteResult,
  SavedRewrite,
  TranslateResult,
} from "@/lib/types";

const MODES = [
  "Improve",
  "Rephrase",
  "Shorten",
  "Expand",
  "Friendly",
  "Formal",
  "Professional",
];

const LANGUAGES = [
  "English",
  "Arabic",
  "Hindi",
  "Malayalam",
  "Tamil",
  "Telugu",
  "Urdu",
  "Bengali",
  "Spanish",
  "French",
  "German",
  "Italian",
  "Portuguese",
  "Russian",
  "Chinese (Simplified)",
  "Japanese",
  "Korean",
  "Turkish",
  "Indonesian",
  "Vietnamese",
];

type Segment = "rewrite" | "translate";

function saveItem(
  onSave: (item: SavedRewrite) => void,
  item: Omit<SavedRewrite, "id" | "createdAt">,
) {
  onSave({ id: newId(), createdAt: Date.now(), ...item });
}

export default function RewriteTab({
  onSave,
  restore,
  incomingText,
  hasKey,
  onOpenSettings,
}: {
  onSave: (item: SavedRewrite) => void;
  restore: { item: SavedRewrite; nonce: number } | null;
  incomingText?: string;
  hasKey: boolean;
  onOpenSettings: () => void;
}) {
  const restored = restore?.item;
  const [segment, setSegment] = useState<Segment>(
    restored?.kind ?? "rewrite",
  );
  const [text, setText] = useState(restored?.text ?? incomingText ?? "");
  const [mode, setMode] = useState(
    restored?.kind === "rewrite" ? restored.label : "Improve",
  );
  const [targetLanguage, setTargetLanguage] = useState(
    restored?.kind === "translate"
      ? restored.label.replace(/^→\s*/, "")
      : "Arabic",
  );
  const [result, setResult] = useState(restored?.resultText ?? "");
  const [resultLabel, setResultLabel] = useState(restored?.label ?? "");
  const [detectedLanguage, setDetectedLanguage] = useState(
    restored?.detectedLanguage ?? "",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const inputStats = getTextStats(text);
  const resultStats = getTextStats(result);

  async function runRewrite(nextMode: string) {
    if (!text.trim()) {
      setError("Please type or paste some text first.");
      return;
    }
    setMode(nextMode);
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await postJson<RewriteResult>("/api/rewrite", {
        text,
        mode: nextMode,
      });
      if (requestRef.current !== requestId) return;
      setResult(data.resultText);
      setResultLabel(data.mode);
      setDetectedLanguage("");
      saveItem(onSave, {
        kind: "rewrite",
        text,
        label: data.mode,
        resultText: data.resultText,
      });
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }

  async function runTranslate() {
    if (!text.trim()) {
      setError("Please type or paste some text first.");
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await postJson<TranslateResult>("/api/translate", {
        text,
        targetLanguage,
      });
      if (requestRef.current !== requestId) return;
      setResult(data.resultText);
      setResultLabel(`→ ${data.targetLanguage}`);
      setDetectedLanguage(data.detectedLanguage);
      saveItem(onSave, {
        kind: "translate",
        text,
        label: `→ ${data.targetLanguage}`,
        resultText: data.resultText,
        detectedLanguage: data.detectedLanguage,
      });
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }

  function useAsInput() {
    setText(result);
    setResult("");
    setResultLabel("");
    setDetectedLanguage("");
    setError("");
  }

  // One-tap fresh start. Text/result state is shared between the
  // Rewrite and Translate segments, so Clear empties both; the chosen
  // segment, style, and target language are kept. Saved history in
  // the Saved tab is never touched, and an in-flight request is ignored.
  function clearAll() {
    requestRef.current++;
    setLoading(false);
    setText("");
    setResult("");
    setResultLabel("");
    setDetectedLanguage("");
    setError("");
  }
  const hasContent = Boolean(text || result || error || loading);

  const labelClass =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400";

  return (
    <div className="space-y-4">
      {!hasKey && <KeyBanner onOpenSettings={onOpenSettings} />}
      <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
        <div
          className="grid grid-cols-2 gap-1 rounded-full bg-neutral-100 dark:bg-neutral-800 p-1"
          role="tablist"
          aria-label="Rewrite or translate"
        >
          {(
            [
              ["rewrite", "✍️ Rewrite"],
              ["translate", "🌐 Translate"],
            ] as Array<[Segment, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={segment === key}
              onClick={() => setSegment(key)}
              className={`rounded-full px-3 py-2.5 text-sm font-semibold transition ${
                segment === key
                  ? "bg-emerald-600 text-white"
                  : "text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="mt-4 block">
          <span className={labelClass}>Your text</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            maxLength={8000}
            placeholder={
              segment === "rewrite"
                ? "Type or paste text, then tap a style below…"
                : "Type or paste text to translate…"
            }
            className="w-full resize-y rounded-2xl border bg-transparent dark:bg-neutral-800/40 border-neutral-300 dark:border-neutral-700 p-3 leading-relaxed outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900"
          />
        </label>
        <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
          {inputStats.words} words · {inputStats.characters} characters
        </p>

        {segment === "rewrite" ? (
          <>
            <p className={`${labelClass} mt-4`}>Tap a style</p>
            <div className="flex flex-wrap gap-2">
              {MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={loading || !hasKey}
                  onClick={() => void runRewrite(m)}
                  aria-pressed={mode === m && Boolean(result)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    mode === m && result
                      ? "bg-emerald-600 text-white"
                      : "bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-emerald-50 dark:hover:bg-emerald-950 hover:text-emerald-700 dark:hover:text-emerald-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-44 flex-1">
              <span className={labelClass}>Translate to</span>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="w-full rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900"
              >
                {LANGUAGES.map((language) => (
                  <option key={language} value={language}>
                    {language}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={loading || !hasKey}
              onClick={() => void runTranslate()}
              className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Translating…" : "Translate"}
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <ClearButton onClick={clearAll} disabled={!hasContent} />
        </div>

        {loading && segment === "rewrite" && (
          <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">Rewriting…</p>
        )}
        {!hasKey && (
          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
            Add your AI key in Settings to use this.
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </section>

      {result && (
        <section className="rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              {segment === "translate" ? "Translation" : "Rewritten"} ·{" "}
              {resultLabel}
              {detectedLanguage ? ` · from ${detectedLanguage}` : ""}
            </h3>
            <span className="text-xs text-neutral-400 dark:text-neutral-500">
              {inputStats.words} → {resultStats.words} words
            </span>
          </div>
          <p className="mt-3 whitespace-pre-wrap rounded-2xl border border-emerald-100 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/50 p-4 leading-relaxed">
            {result}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={useAsInput}
              className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Insert ↑ use as input
            </button>
            <button
              type="button"
              disabled={loading || !hasKey}
              onClick={() =>
                void (segment === "translate"
                  ? runTranslate()
                  : runRewrite(mode))
              }
              className="rounded-full border border-neutral-300 dark:border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-700 dark:text-neutral-200 transition hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              ↻ Regenerate
            </button>
            <CopyButton text={result} />
          </div>
        </section>
      )}
    </div>
  );
}
