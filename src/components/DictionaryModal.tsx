"use client";

import { useEffect, useState } from "react";
import { postJson } from "@/lib/api-client";
import type { DefinitionResult } from "@/lib/types";

export default function DictionaryModal({
  word,
  context,
  onClose,
}: {
  word: string;
  context: string;
  onClose: () => void;
}) {
  const [result, setResult] = useState<DefinitionResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    postJson<DefinitionResult>("/api/define", { word, context })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load definition.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [word, context]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Dictionary: ${word}`}
      onClick={onClose}
    >
      <div
        className="glass-card max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[28px] p-5 sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-2xl font-bold">{result?.word ?? word}</h3>
            {result && (
              <p className="text-sm italic text-emerald-700 dark:text-emerald-300">
                {result.partOfSpeech}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dictionary"
            className="glass-icon-btn flex h-9 w-9 items-center justify-center text-lg leading-none text-neutral-600 dark:text-neutral-300"
          >
            ×
          </button>
        </div>

        {loading && <p className="mt-4 text-neutral-500 dark:text-neutral-400">Loading…</p>}
        {error && (
          <p className="mt-4 rounded-xl bg-red-50 dark:bg-red-950 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        {result && (
          <div className="mt-3 space-y-3">
            <p className="text-base leading-relaxed">{result.definition}</p>
            {result.synonyms.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-neutral-500 dark:text-neutral-400">
                  Similar words
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {result.synonyms.map((s) => (
                    <span
                      key={s}
                      className="chip-glass px-2.5 py-1 text-sm text-emerald-800 dark:text-emerald-200"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {result.example && (
              <div>
                <p className="text-sm font-semibold text-neutral-500 dark:text-neutral-400">
                  Example
                </p>
                <p className="mt-0.5 italic text-neutral-700 dark:text-neutral-200">
                  “{result.example}”
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
