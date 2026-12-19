"use client";

import { useEffect, useState } from "react";

type ThemeChoice = "system" | "light" | "dark";

const STORAGE_KEY = "grammar-checker:theme";
const NEXT: Record<ThemeChoice, ThemeChoice> = {
  system: "light",
  light: "dark",
  dark: "system",
};
const ICON: Record<ThemeChoice, string> = {
  system: "🖥️",
  light: "☀️",
  dark: "🌙",
};
const LABEL: Record<ThemeChoice, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

function applyTheme(choice: ThemeChoice) {
  const dark =
    choice === "dark" ||
    (choice === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export default function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const initial: ThemeChoice =
      saved === "light" || saved === "dark" ? saved : "system";
    // Browser-only storage can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(initial);
    applyTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const current = window.localStorage.getItem(STORAGE_KEY);
      if (current !== "light" && current !== "dark") applyTheme("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function cycle() {
    const next = NEXT[choice];
    setChoice(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next);
  }

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={`Theme: ${choice}. Tap to change theme.`}
      title="Tap to change theme (System / Light / Dark)"
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 text-xs font-semibold text-neutral-600 shadow-sm transition hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 sm:px-3 sm:text-sm"
    >
      <span aria-hidden="true">{ICON[choice]}</span>
      <span className="hidden sm:inline">{LABEL[choice]}</span>
    </button>
  );
}
