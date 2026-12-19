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
  tone?: "neutral" | "amber";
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
    tone === "amber"
      ? "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      : "bg-neutral-50 text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300";
  const buttonClass =
    tone === "amber"
      ? "border-amber-300 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-900"
      : "border-neutral-300 text-neutral-500 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800";

  if (!expanded) {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          aria-label={label}
          title={label}
          className={`flex h-7 w-7 items-center justify-center rounded-full border text-sm font-semibold transition ${buttonClass}`}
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
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition ${buttonClass}`}
      >
        ⓘ
      </button>
    </div>
  );
}
