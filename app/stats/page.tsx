"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import {
  finishedBooksInRange,
  formatMinutes,
  formatSessionLabel,
  getActiveDays,
  getBooksFinishedByMonth,
  getGenreCounts,
  getMinutesRead,
  getPagesInRange,
  getRangeDaysActivity,
  getReadingStreak,
  resolveStatsRange,
  sessionsInRange,
  type StatsRangeKey,
} from "@/data/books";
import { useBooks } from "@/store/books";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const RANGE_OPTIONS: { value: StatsRangeKey; label: string }[] = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom…" },
];

const selectCls =
  "appearance-none rounded-full border border-line bg-card py-1.5 pl-3 pr-8 text-[12px] font-medium text-ink-900 outline-none transition-colors focus:border-forest-500";

export default function StatsPage() {
  const { books, sessions } = useBooks();
  const now = new Date();
  const [rangeKey, setRangeKey] = useState<StatsRangeKey>("year");
  const [customMonth, setCustomMonth] = useState(now.getMonth());
  const [customYear, setCustomYear] = useState(now.getFullYear());

  const range = resolveStatsRange(rangeKey, { customMonth, customYear });
  const inRange = sessionsInRange(sessions, range);
  const finishedInRange = finishedBooksInRange(books, sessions, range);

  // Year view keeps the monthly finishes chart; every other range shows
  // pages per day across the selected days.
  const finished = getBooksFinishedByMonth(books);
  const days = getRangeDaysActivity(sessions, range);
  const rangePages = getPagesInRange(books, sessions, range);
  const rangeMinutes = getMinutesRead(inRange);
  const activeDays = getActiveDays(sessions, range);
  // Streak as of the range end — "now" for current ranges, historically
  // accurate for a custom past month.
  const streak = getReadingStreak(sessions, range.end - 1);
  const avgPerDay = Math.round(rangePages / Math.max(1, range.days));
  const readingNow = books.filter((b) => b.status === "reading").length;
  const recent = inRange.slice(-5).reverse();
  const titleOf = (bookId: string) =>
    books.find((b) => b.id === bookId)?.title ?? "A book no longer shelved";

  // Genres follow the range: books finished or actively read within it.
  const activeBookIds = new Set([
    ...finishedInRange.map((b) => b.id),
    ...inRange.map((s) => s.bookId),
  ]);
  const genres = getGenreCounts(books.filter((b) => activeBookIds.has(b.id))).slice(0, 5);

  const max = Math.max(1, ...finished);
  // Highlight the most recent month that has the peak count.
  let peak = 0;
  finished.forEach((n, i) => {
    if (n > 0 && n >= finished[peak]) peak = i;
  });
  const hasFinishes = finished.some((n) => n > 0);

  const tiles = [
    { label: "Books finished", value: `${finishedInRange.length}` },
    { label: "Pages read", value: rangePages.toLocaleString("en-US") },
    { label: "Time reading", value: formatMinutes(rangeMinutes) },
    { label: "Sessions", value: `${inRange.length}` },
    { label: "Active days", value: `${activeDays}` },
    { label: "Day streak", value: `${streak}` },
    { label: "Avg. pages/day", value: `${avgPerDay}` },
    { label: "Reading now", value: `${readingNow}` },
  ];

  const topGenreMax = Math.max(1, ...genres.map((g) => g.count));
  const dayMax = Math.max(1, ...days.map((d) => d.pages));
  const hasDayActivity = rangePages > 0;
  const yearOptions = Array.from({ length: 6 }, (_, i) => now.getFullYear() - i);

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-32 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <header className="flex items-start justify-between gap-3">
            <h1 className="font-serif-display text-[26px] font-semibold leading-tight text-ink-900">
              Reading Stats
            </h1>
            <span className="relative mt-1 shrink-0">
              <select
                aria-label="Stats time range"
                value={rangeKey}
                onChange={(e) => setRangeKey(e.target.value as StatsRangeKey)}
                className={selectCls}
              >
                {RANGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
                strokeWidth={2}
              />
            </span>
          </header>

          {rangeKey === "custom" ? (
            <div className="mt-3 flex gap-2">
              <span className="relative flex-1">
                <select
                  aria-label="Custom month"
                  value={customMonth}
                  onChange={(e) => setCustomMonth(Number(e.target.value))}
                  className={`${selectCls} w-full rounded-2xl py-2.5`}
                >
                  {FULL_MONTHS.map((m, i) => (
                    <option key={m} value={i}>
                      {m}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
                  strokeWidth={2}
                />
              </span>
              <span className="relative w-28 shrink-0">
                <select
                  aria-label="Custom year"
                  value={customYear}
                  onChange={(e) => setCustomYear(Number(e.target.value))}
                  className={`${selectCls} w-full rounded-2xl py-2.5`}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
                  strokeWidth={2}
                />
              </span>
            </div>
          ) : null}

          {rangeKey === "year" ? (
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
          ) : (
            <section
              aria-label={`Pages per day, ${range.label}`}
              className="mt-5 rounded-3xl border border-line bg-card px-4 py-4"
              style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
                  Pages per day
                </h2>
                <p className="text-[12px] tabular-nums text-ink-400">{range.label}</p>
              </div>
              {hasDayActivity ? (
                <div
                  className={`mt-3 flex h-28 items-end ${days.length > 10 ? "gap-1" : "gap-2"}`}
                  role="img"
                  aria-label={`Pages per day: ${days.map((d) => `${d.monthDay} ${d.pages}`).join(", ")}`}
                >
                  {days.map((d) => {
                    const dayNum = new Date(d.key).getDate();
                    const showLabel =
                      days.length <= 10 || dayNum === 1 || dayNum % 5 === 0;
                    return (
                      <div
                        key={d.key}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                        title={`${d.monthDay}: ${d.pages} ${d.pages === 1 ? "page" : "pages"}${d.minutes > 0 ? ` · ${formatMinutes(d.minutes)}` : ""}`}
                      >
                        <div
                          className={`w-full rounded-[5px] ${
                            d.isToday
                              ? "bg-forest-600"
                              : d.pages > 0
                                ? "bg-forest-500/45"
                                : "bg-cream-200"
                          }`}
                          style={{ height: d.pages > 0 ? `${Math.max(14, (d.pages / dayMax) * 100)}%` : "5%" }}
                        />
                        <span className={`text-[9px] tabular-nums ${d.isToday ? "font-semibold text-ink-900" : "text-ink-400"}`}>
                          {showLabel ? (days.length <= 10 ? d.dayInitial : dayNum) : " "}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-4 text-center text-[13px] text-ink-600">
                  Nothing logged {range.label === "This week" ? "this week" : `in ${range.label}`} yet — your days appear here.
                </p>
              )}
            </section>
          )}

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
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="top-genres" className="font-serif-display text-[16px] font-semibold text-ink-900">
                Most Read Genres
              </h2>
              <p className="text-[12px] tabular-nums text-ink-400">{range.label}</p>
            </div>
            {genres.length > 0 ? (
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
            ) : (
              <p className="py-4 text-center text-[13px] text-ink-600">
                No reading activity {range.label === "This week" ? "this week" : `in ${range.label}`} yet.
              </p>
            )}
          </section>

          <section
            aria-labelledby="recent-sessions"
            className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="recent-sessions" className="font-serif-display text-[16px] font-semibold text-ink-900">
                Recent Sessions
              </h2>
              <p className="text-[12px] tabular-nums text-ink-400">{range.label}</p>
            </div>
            {recent.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2.5">
                {recent.map((s) => (
                  <li key={s.id} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-ink-900">
                        {titleOf(s.bookId)}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-ink-400">
                        {formatSessionLabel(s.createdAt)}
                        {s.minutes > 0 ? ` · ${formatMinutes(s.minutes)}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums text-forest-700">
                      +{s.pages} {s.pages === 1 ? "page" : "pages"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-center text-[13px] text-ink-600">
                No sessions {range.label === "This week" ? "this week" : `in ${range.label}`} — open a book and start one.
              </p>
            )}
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
