"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * A long info/warning note that shows in full for a few seconds, then
 * shrinks to a small ⓘ button so it stops taking up space. Tapping ⓘ
 * shows it again (tap again, or wait a few seconds, to shrink it).
 * Only for information — never for errors or things the user must act on.
 */
export default function InfoNote({
  children,
  label = "More information",
  tone = "neutral",
  active = true,
  className = "mt-3",
}: {
  children: ReactNode;
  label?: string;
  tone?: "neutral" | "strong";
  /** Timer only runs while the containing tab is visible. */
  active?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (!active || !expanded) return;
    const timer = setTimeout(() => setExpanded(false), 5000);
    return () => clearTimeout(timer);
  }, [active, expanded]);

  const toneClass =
    tone === "strong"
      ? "bg-stone-100 text-stone-800 dark:bg-stone-800/70 dark:text-stone-200"
      : "bg-stone-100 text-stone-600 dark:bg-stone-800/60 dark:text-stone-300";
  const buttonClass =
    tone === "strong"
      ? "border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-800 dark:text-stone-300 dark:hover:bg-stone-900"
      : "border-stone-300 text-stone-500 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-400 dark:hover:bg-stone-800";

  if (!expanded) {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          aria-label={label}
          title={label}
          className={`glass-icon-btn flex h-8 w-8 items-center justify-center text-sm font-semibold ${buttonClass}`}
        >
          ⓘ
        </button>
      </div>
    );
  }

  return (
    <div
      className={`${className} flex items-start gap-2 rounded-xl p-3 text-sm leading-relaxed ${toneClass}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        onClick={() => setExpanded(false)}
        aria-expanded={true}
        aria-label={`Hide: ${label}`}
        title="Hide"
        className={`glass-icon-btn flex h-8 w-8 shrink-0 items-center justify-center text-sm font-semibold ${buttonClass}`}
      >
        ⓘ
      </button>
    </div>
  );
}
