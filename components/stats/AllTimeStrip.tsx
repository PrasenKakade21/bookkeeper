import type { LifetimeTotals } from "@/data/books";
import { formatMinutes } from "@/data/books";

interface AllTimeStripProps {
  totals: LifetimeTotals;
  bestStreak: number;
}

/** Lifetime totals; the parent hides this when there is no history. */
export default function AllTimeStrip({ totals, bestStreak }: AllTimeStripProps) {
  const items = [
    { label: "Books finished", value: `${totals.booksFinished}` },
    { label: "Pages read", value: totals.pages.toLocaleString("en-US") },
    { label: "Time reading", value: formatMinutes(totals.minutes) },
    { label: "Best streak", value: bestStreak > 0 ? `${bestStreak} days` : "—" },
  ];
  return (
    <section
      aria-label="All-time totals"
      className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
    >
      <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">All time</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-[11.5px] text-ink-400">{item.label}</dt>
            <dd className="mt-0.5 truncate font-serif-display text-[20px] font-semibold tabular-nums leading-none text-ink-900">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
