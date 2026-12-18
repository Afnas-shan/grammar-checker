import type { TextStats } from "./types";

function countSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!cleaned) return 0;
  if (cleaned.length <= 3) return 1;
  const groups = cleaned
    .replace(/(?:[^laeiouy]e|ed|es)$/, "")
    .match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function getTextStats(text: string): TextStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const sentenceMatches = trimmed.match(/[^.!?]+[.!?]+/g);
  const sentences = trimmed
    ? Math.max(1, sentenceMatches ? sentenceMatches.length : 1)
    : 0;
  const characters = text.length;
  const readingTimeSeconds =
    words.length === 0 ? 0 : Math.max(1, Math.round((words.length / 200) * 60));

  let readability: number | null = null;
  let readabilityLabel = "—";
  if (words.length >= 5 && sentences > 0) {
    const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
    const flesch =
      206.835 -
      1.015 * (words.length / sentences) -
      84.6 * (syllables / words.length);
    readability = Math.round(Math.min(100, Math.max(0, flesch)));
    readabilityLabel =
      readability >= 80
        ? "Very easy"
        : readability >= 60
          ? "Easy"
          : readability >= 40
            ? "Medium"
            : "Hard";
  }

  return {
    words: words.length,
    sentences,
    characters,
    readingTimeSeconds,
    readability,
    readabilityLabel,
  };
}

export function formatReadingTime(seconds: number): string {
  if (seconds <= 0) return "0 sec";
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} min ${rest} sec` : `${minutes} min`;
}
