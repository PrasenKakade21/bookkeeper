"use client";

import BottomNav from "@/components/BottomNav";
import {
  getBooksFinishedByMonth,
  getGenreCounts,
  getPagesRead,
} from "@/data/books";
import { useBooks } from "@/store/books";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayOfYear(date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86_400_000);
}

export default function StatsPage() {
  const { books } = useBooks();
  const finished = getBooksFinishedByMonth(books);
  const genres = getGenreCounts(books).slice(0, 5);
  const booksRead = books.filter((b) => b.status === "read").length;
  const pagesRead = getPagesRead(books);
  const avgPerDay = Math.round(pagesRead / Math.max(1, dayOfYear()));
  const readingNow = books.filter((b) => b.status === "reading").length;

  const max = Math.max(1, ...finished);
  // Highlight the most recent month that has the peak count.
  let peak = 0;
  finished.forEach((n, i) => {
    if (n > 0 && n >= finished[peak]) peak = i;
  });
  const hasFinishes = finished.some((n) => n > 0);

  const tiles = [
    { label: "Books read", value: `${booksRead}` },
    { label: "Pages read", value: pagesRead.toLocaleString("en-US") },
    { label: "Avg. pages/day", value: `${avgPerDay}` },
    { label: "Reading now", value: `${readingNow}` },
  ];

  const topGenreMax = Math.max(1, ...genres.map((g) => g.count));

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-32 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <header className="flex items-start justify-between gap-3">
            <h1 className="font-serif-display text-[26px] font-semibold leading-tight text-ink-900">
              Reading Stats
            </h1>
            <span className="mt-1 shrink-0 rounded-full border border-line bg-card px-3 py-1.5 text-[12px] font-medium text-ink-600">
              This Year
            </span>
          </header>

          <section
            aria-label="Books finished per month"
            className="mt-5 rounded-3xl border border-line bg-card px-4 pb-3 pt-4"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            {hasFinishes ? (
              <div className="relative">
                {/* peak tooltip */}
                <div
                  className="pointer-events-none absolute -top-1 z-10 -translate-x-1/2 rounded-full bg-forest-700 px-2.5 py-1 text-[11px] font-medium tabular-nums text-cream-50"
                  style={{ left: `${((peak + 0.5) / 12) * 100}%` }}
                >
                  {finished[peak]} {finished[peak] === 1 ? "book" : "books"}
                </div>
                <div className="flex h-36 items-end gap-[7px] pt-8" role="img" aria-label={`Books finished per month: ${finished.map((n, i) => `${MONTHS[i]} ${n}`).join(", ")}`}>
                  {finished.map((n, i) => (
                    <div key={MONTHS[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${MONTHS[i]}: ${n} ${n === 1 ? "book" : "books"}`}>
                      <div
                        className={`w-full rounded-[5px] ${
                          i === peak ? "bg-forest-600" : n > 0 ? "bg-forest-500/45" : "bg-cream-200"
                        }`}
                        style={{ height: n > 0 ? `${Math.max(14, (n / max) * 100)}%` : "5%" }}
                      />
                      <span className="text-[9px] text-ink-400">{MONTHS[i]}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="py-6 text-center text-[13px] text-ink-600">
                No finished books yet this year — your chart will grow here.
              </p>
            )}
          </section>

          <section aria-label="Totals" className="mt-3 grid grid-cols-2 gap-2.5">
            {tiles.map((t) => (
              <div key={t.label} className="rounded-3xl border border-line bg-card px-4 py-4">
                <p className="font-serif-display text-[24px] font-semibold tabular-nums leading-none text-ink-900">
                  {t.value}
                </p>
                <p className="mt-1.5 text-[12px] text-ink-600">{t.label}</p>
              </div>
            ))}
          </section>

          <section
            aria-labelledby="top-genres"
            className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
          >
            <h2 id="top-genres" className="font-serif-display text-[16px] font-semibold text-ink-900">
              Most Read Genres
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {genres.map((g) => (
                <li key={g.genre} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 truncate text-[12.5px] text-ink-600">{g.genre}</span>
                  <div className="h-[9px] flex-1 overflow-hidden rounded-full bg-cream-200">
                    <div
                      className="h-full rounded-full bg-forest-600/80"
                      style={{ width: `${Math.max(8, (g.count / topGenreMax) * 100)}%` }}
                    />
                  </div>
                  <span className="w-4 shrink-0 text-right text-[12.5px] font-semibold tabular-nums text-ink-900">
                    {g.count}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            Slow reading is still reading.
          </p>
        </main>

        <BottomNav active="stats" />
      </div>
    </div>
  );
}
