import type { BestDay, LongestSessionInfo } from "@/data/books";
import { formatMinutes } from "@/data/books";

interface RecordsStripProps {
  bestDay: BestDay | null;
  bestDayLabel: string;
  longestStreak: number;
  longestSession: LongestSessionInfo | null;
  longestSessionTitle: string;
}

/** Personal records across all history: best day, longest streak, longest session. */
export default function RecordsStrip({
  bestDay,
  bestDayLabel,
  longestStreak,
  longestSession,
  longestSessionTitle,
}: RecordsStripProps) {
  const records = [
    {
      label: "Best day",
      value: bestDay ? `${bestDay.pages.toLocaleString("en-US")}` : "—",
      note: bestDay ? `${bestDay.pages === 1 ? "page" : "pages"} · ${bestDayLabel}` : "No sessions yet",
    },
    {
      label: "Longest streak",
      value: longestStreak > 0 ? `${longestStreak}` : "—",
      note: longestStreak > 0 ? `${longestStreak === 1 ? "day" : "days"} in a row` : "No streak yet",
    },
    {
      label: "Longest session",
      value: longestSession ? formatMinutes(longestSession.minutes) : "—",
      note: longestSession ? longestSessionTitle : "No timed sessions",
    },
  ];
  return (
    <section aria-label="Personal records" className="mt-5">
      <h2 className="px-1 text-[12px] font-medium uppercase tracking-wide text-ink-400">
        Personal records
      </h2>
      <div className="mt-2 grid grid-cols-3 gap-2.5">
        {records.map((r) => (
          <div key={r.label} className="rounded-3xl border border-line bg-card px-3 py-3.5">
            <p className="text-[11.5px] font-medium text-ink-400">{r.label}</p>
            <p className="mt-1 truncate font-serif-display text-[19px] font-semibold tabular-nums leading-none text-ink-900">
              {r.value}
            </p>
            <p className="mt-1.5 truncate text-[11.5px] leading-tight text-ink-600">{r.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
