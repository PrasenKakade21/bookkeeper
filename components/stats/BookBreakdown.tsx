import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";

export interface BookBreakdownRow {
  bookId: string;
  title: string;
  pages: number;
  share: number; // 0–1 of the range total
  finished: boolean;
}

interface BookBreakdownProps {
  rows: BookBreakdownRow[];
  rangeLabel: string;
}

const PREVIEW_COUNT = 5;

/** Per-book share of the range, tappable through to each book. */
export default function BookBreakdown({ rows, rangeLabel }: BookBreakdownProps) {
  const [showAll, setShowAll] = useState(false);
  if (rows.length === 0) return null;
  const visible = showAll ? rows : rows.slice(0, PREVIEW_COUNT);
  return (
    <section
      aria-label={`Books read, ${rangeLabel}`}
      className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
          Your books
        </h2>
        <p className="text-[12px] tabular-nums text-ink-400">{rangeLabel}</p>
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        {visible.map((r) => (
          <li key={r.bookId}>
            <Link href={`/book/${r.bookId}`} className="group block">
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink-900 group-active:underline">
                  {r.title}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {r.finished ? (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-forest-700/10 px-1.5 py-0.5 text-[10.5px] font-medium text-forest-700">
                      <Check className="h-3 w-3" strokeWidth={2.5} />
                      Finished
                    </span>
                  ) : null}
                  <span className="text-[12.5px] font-semibold tabular-nums text-ink-900">
                    {r.pages.toLocaleString("en-US")}
                  </span>
                </span>
              </span>
              <span className="mt-1.5 block h-[7px] overflow-hidden rounded-full bg-cream-200">
                <span
                  className="block h-full rounded-full bg-forest-600/80"
                  style={{ width: `${Math.max(6, r.share * 100)}%` }}
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > PREVIEW_COUNT ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 w-full rounded-full border border-line py-2 text-[12.5px] font-medium text-ink-600 transition-colors active:bg-cream-200"
        >
          {showAll ? "Show fewer" : `Show all ${rows.length} books`}
        </button>
      ) : null}
    </section>
  );
}
