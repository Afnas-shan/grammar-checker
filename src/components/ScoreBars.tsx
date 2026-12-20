import type { Scores } from "@/lib/types";

function barColor(score: number): string {
  if (score >= 80) return "bg-stone-800 dark:bg-stone-100";
  if (score >= 55) return "bg-stone-400";
  return "bg-red-400";
}

export default function ScoreBars({ scores }: { scores: Scores }) {
  const rows: Array<[string, number]> = [
    ["Correctness", scores.correctness],
    ["Clarity", scores.clarity],
    ["Engagement", scores.engagement],
    ["Delivery", scores.delivery],
  ];
  return (
    <div className="flex items-center gap-4">
      <div className="glass-card-accent flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-2">
        <span className="text-2xl font-bold leading-none text-stone-700 dark:text-stone-300">
          {scores.overall}
        </span>
        <span className="text-[10px] font-medium uppercase tracking-wide text-stone-600 dark:text-stone-400">
          Score
        </span>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center gap-2 text-sm">
            <span className="w-24 shrink-0 text-stone-600 dark:text-stone-300">{label}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700">
              <div
                className={`h-full rounded-full ${barColor(value)}`}
                style={{ width: `${value}%` }}
              />
            </div>
            <span className="w-8 shrink-0 text-right font-semibold">
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
