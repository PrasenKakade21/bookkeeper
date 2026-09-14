import type { WeekdayPages } from "@/data/books";

interface RhythmBarsProps {
  weekdays: WeekdayPages[];
  rangeLabel: string;
}

const DAY_PLURALS: Record<string, string> = {
  Sun: "Sundays",
  Mon: "Mondays",
  Tue: "Tuesdays",
  Wed: "Wednesdays",
  Thu: "Thursdays",
  Fri: "Fridays",
  Sat: "Saturdays",
};

/** Pages by weekday (Sunday first); the peak day is highlighted. */
export default function RhythmBars({ weekdays, rangeLabel }: RhythmBarsProps) {
  const total = weekdays.reduce((sum, w) => sum + w.pages, 0);
  if (total <= 0) return null;
  const max = Math.max(1, ...weekdays.map((w) => w.pages));
  const peak = weekdays.reduce((a, b) => (b.pages > a.pages ? b : a));
  return (
    <section
      aria-label={`Reading rhythm by weekday, ${rangeLabel}`}
      className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
          Rhythm
        </h2>
        <p className="text-[12px] tabular-nums text-ink-400">{rangeLabel}</p>
      </div>
      <div
        className="mt-3 flex h-24 items-end gap-2"
        role="img"
        aria-label={`Pages by weekday: ${weekdays.map((w) => `${w.weekday} ${w.pages}`).join(", ")}`}
      >
        {weekdays.map((w) => (
          <div
            key={w.weekday}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            title={`${w.weekday}: ${w.pages} ${w.pages === 1 ? "page" : "pages"}`}
          >
            <div
              className={`w-full rounded-[5px] ${
                w.weekday === peak.weekday ? "bg-forest-600" : w.pages > 0 ? "bg-forest-500/45" : "bg-cream-200"
              }`}
              style={{ height: w.pages > 0 ? `${Math.max(14, (w.pages / max) * 100)}%` : "5%" }}
            />
            <span
              className={`text-[9px] ${w.weekday === peak.weekday ? "font-semibold text-ink-900" : "text-ink-400"}`}
            >
              {w.weekday}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[12.5px] italic text-ink-400">
        You read most on {DAY_PLURALS[peak.weekday] ?? `${peak.weekday}s`}.
      </p>
    </section>
  );
}
