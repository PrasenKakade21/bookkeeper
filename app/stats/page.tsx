"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import HeroCard from "@/components/stats/HeroCard";
import TileGroup from "@/components/stats/TileGroup";
import RecordsStrip from "@/components/stats/RecordsStrip";
import ConsistencyHeatmap from "@/components/stats/ConsistencyHeatmap";
import RhythmBars from "@/components/stats/RhythmBars";
import BookBreakdown from "@/components/stats/BookBreakdown";
import GenreShares from "@/components/stats/GenreShares";
import WeeklyCubes from "@/components/stats/WeeklyCubes";
import AllTimeStrip from "@/components/stats/AllTimeStrip";
import {
  finishedBooksInRange,
  formatDelta,
  formatMinutes,
  formatSessionLabel,
  getActiveDays,
  getBestDay,
  getBookPagesInRange,
  getBooksFinishedByMonth,
  getFirstSessionDay,
  getGenreCounts,
  getHeatmapDays,
  getLifetimeTotals,
  getLongestSession,
  getLongestStreak,
  getMinutesRead,
  getPaceStats,
  getPagesInRange,
  getRangeDaysActivity,
  getReadingStreak,
  getWeekdayPages,
  getWeeklyActivity,
  previousStatsRange,
  resolveStatsRange,
  sessionsInRange,
  type StatsRangeKey,
} from "@/data/books";
import { useBooks } from "@/store/books";

const DAY_MS = 86_400_000;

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

interface Selection {
  key: number;
  start: number;
  end: number;
  label: string;
}

const dayStart = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export default function StatsPage() {
  const { books, sessions } = useBooks();
  const now = new Date();
  const [rangeKey, setRangeKey] = useState<StatsRangeKey>("year");
  const [customMonth, setCustomMonth] = useState(now.getMonth());
  const [customYear, setCustomYear] = useState(now.getFullYear());
  const [selection, setSelection] = useState<Selection | null>(null);

  const changeRange = (key: StatsRangeKey) => {
    setRangeKey(key);
    setSelection(null);
  };

  const range = resolveStatsRange(rangeKey, { customMonth, customYear });
  const prevRange = previousStatsRange(range);
  const inRange = sessionsInRange(sessions, range);
  const finishedInRange = finishedBooksInRange(books, sessions, range);

  // Hero: pages + finishes, with a delta against the previous period.
  const rangePages = getPagesInRange(books, sessions, range);
  const prevPages = getPagesInRange(books, sessions, prevRange);
  const delta = formatDelta(rangePages, prevPages);

  // Year view keeps the monthly finishes chart and gains weekly activity
  // bars; every other range shows pages per day.
  const finished = getBooksFinishedByMonth(books);
  const days = getRangeDaysActivity(sessions, range);
  const weeks = getWeeklyActivity(sessions, range);
  const rangeMinutes = getMinutesRead(inRange);
  const activeDays = getActiveDays(sessions, range);
  // Streak as of the range end — "now" for current ranges, historically
  // accurate for a custom past month.
  const streak = getReadingStreak(sessions, range.end - 1);
  const pace = getPaceStats(inRange);
  const recent = inRange.slice(-5).reverse();
  const titleOf = (bookId: string) =>
    books.find((b) => b.id === bookId)?.title ?? "A book no longer shelved";

  // Finish markers: days/weeks containing a session that completed a book.
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const finishDays = new Set<number>();
  const finishWeeks = new Set<number>();
  for (const s of sessions) {
    const b = bookMap.get(s.bookId);
    if (b && b.totalPages > 0 && s.toPage >= b.totalPages) {
      const day = dayStart(s.createdAt);
      finishDays.add(day);
      finishWeeks.add(day - ((new Date(day).getDay() + 6) % 7) * DAY_MS);
    }
  }

  // Records across all history.
  const bestDay = getBestDay(sessions);
  const longestStreak = getLongestStreak(sessions);
  const longestSession = getLongestSession(sessions);

  // Rhythm, per-book breakdown, genres.
  const weekdays = getWeekdayPages(inRange);
  const bookStats = getBookPagesInRange(books, sessions, range).filter(
    (r) => r.pages > 0 || r.minutes > 0,
  );
  const bookRows = bookStats.map((r) => ({
    bookId: r.bookId,
    title: titleOf(r.bookId),
    pages: r.pages,
    share: r.pages / Math.max(1, rangePages),
    finished: r.finished,
  }));

  // Genres follow the range: books finished or actively read within it.
  const activeBookIds = new Set([
    ...finishedInRange.map((b) => b.id),
    ...inRange.map((s) => s.bookId),
  ]);
  const genres = getGenreCounts(books.filter((b) => activeBookIds.has(b.id))).slice(0, 5);

  // Heatmap hides until the account has a full week of history.
  const heatmap = getHeatmapDays(sessions);
  const firstDay = getFirstSessionDay(sessions);
  const showHeatmap = firstDay != null && dayStart(now.getTime()) - firstDay >= 6 * DAY_MS;

  const lifetime = getLifetimeTotals(books, sessions);

  const heroCaptionParts: string[] = [];
  if (activeDays > 0) heroCaptionParts.push(`${activeDays} active ${activeDays === 1 ? "day" : "days"}`);
  if (bestDay && bestDay.pages > 0) {
    heroCaptionParts.push(
      `best day ${bestDay.pages.toLocaleString("en-US")} pages (${formatSessionLabel(bestDay.key)})`,
    );
  }

  const toggleSelection = (next: Selection) => {
    setSelection((cur) => (cur?.key === next.key ? null : next));
  };

  const drillSessions = selection
    ? sessions
        .filter((s) => s.createdAt >= selection.start && s.createdAt < selection.end)
        .sort((a, b) => b.createdAt - a.createdAt)
    : [];
  const shownSessions = selection ? drillSessions : recent;

  const max = Math.max(1, ...finished);
  // Highlight the most recent month that has the peak count.
  let peak = 0;
  finished.forEach((n, i) => {
    if (n > 0 && n >= finished[peak]) peak = i;
  });
  const hasFinishes = finished.some((n) => n > 0);

  const dayMax = Math.max(1, ...days.map((d) => d.pages));
  const hasDayActivity = rangePages > 0;
  const yearOptions = Array.from({ length: 6 }, (_, i) => now.getFullYear() - i);

  const volumeTiles = [
    { label: "Time reading", value: formatMinutes(rangeMinutes) },
    { label: "Pages per hour", value: pace.pagesPerHour > 0 ? `${pace.pagesPerHour}/h` : "—" },
    { label: "Avg session", value: inRange.length > 0 ? formatMinutes(pace.avgSessionMinutes) : "—" },
  ];
  const consistencyTiles = [
    { label: "Day streak", value: `${streak}` },
    { label: "Active days", value: `${activeDays}` },
    { label: "Avg pages/day", value: `${Math.round(rangePages / Math.max(1, range.days))}` },
  ];

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <div className="mx-auto min-h-dvh w-full max-w-5xl pb-32 md:pb-12">
        <main className="px-5 pt-6 sm:px-8 md:pt-8">
          <header className="flex items-start justify-between gap-3">
            <h1 className="font-serif-display text-[26px] font-semibold leading-tight text-ink-900 sm:text-[28px]">
              Reading Stats
            </h1>
            <span className="relative mt-1 shrink-0">
              <select
                aria-label="Stats time range"
                value={rangeKey}
                onChange={(e) => changeRange(e.target.value as StatsRangeKey)}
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
            <div className="mt-3 flex max-w-sm gap-2">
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

          <HeroCard
            pages={rangePages}
            finishedCount={finishedInRange.length}
            delta={delta}
            prevLabel={prevRange.label}
            rangeLabel={range.label}
            caption={heroCaptionParts.join(" · ")}
          />

          {rangeKey === "year" ? (
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
              <section
                aria-label="Books finished per month"
                className="min-w-0 rounded-3xl border border-line bg-card px-4 pb-3 pt-4"
                style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
                    Books finished per month
                  </h2>
                  <p className="text-[12px] tabular-nums text-ink-400">{range.label}</p>
                </div>
                {hasFinishes ? (
                  <div className="mt-2 flex h-36 items-end gap-[7px]" role="img" aria-label={`Books finished per month: ${finished.map((n, i) => `${MONTHS[i]} ${n}`).join(", ")}`}>
                    {finished.map((n, i) => (
                      <div key={MONTHS[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${MONTHS[i]}: ${n} ${n === 1 ? "book" : "books"}`}>
                        <span className={`h-3.5 text-[10px] font-semibold tabular-nums ${i === peak ? "text-forest-700" : "text-ink-400"}`}>
                          {n > 0 ? n : ""}
                        </span>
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
                ) : (
                  <p className="py-6 text-center text-[13px] text-ink-600">
                    No finished books yet this year — your chart will grow here.
                  </p>
                )}
              </section>

              <section
                aria-label={`Pages per week, ${range.label}`}
                className="min-w-0 rounded-3xl border border-line bg-card px-4 py-4"
                style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
                    Pages per week
                  </h2>
                  <p className="text-[12px] tabular-nums text-ink-400">{range.label}</p>
                </div>
                {hasDayActivity ? (
                  <WeeklyCubes
                    weeks={weeks}
                    selectedKey={selection?.key ?? null}
                    finishWeeks={finishWeeks}
                    minutesLabel={formatMinutes}
                    onSelect={(w) =>
                      toggleSelection({
                        key: w.key,
                        start: w.key,
                        end: w.key + 7 * DAY_MS,
                        label: `Week of ${w.weekLabel}`,
                      })
                    }
                  />
                ) : (
                  <p className="py-4 text-center text-[13px] text-ink-600">
                    Nothing logged {range.label === "This week" ? "this week" : `in ${range.label}`} yet — your weeks appear here.
                  </p>
                )}
              </section>
            </div>
          ) : (
            <section
              aria-label={`Pages per day, ${range.label}`}
              className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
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
                    const selected = selection?.key === d.key;
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() =>
                          toggleSelection({ key: d.key, start: d.key, end: d.key + DAY_MS, label: d.monthDay })
                        }
                        aria-pressed={selected}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                        title={`${d.monthDay}: ${d.pages} ${d.pages === 1 ? "page" : "pages"}${d.minutes > 0 ? ` · ${formatMinutes(d.minutes)}` : ""}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${finishDays.has(d.key) ? "bg-forest-700" : "bg-transparent"}`}
                        />
                        <div
                          className={`w-full rounded-[5px] ${
                            selected
                              ? "bg-forest-600 ring-2 ring-forest-700 ring-offset-1 ring-offset-card"
                              : d.isToday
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
                      </button>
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

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 [&>*]:mt-0 [&>*]:min-w-0">
            <TileGroup title="Volume" tiles={volumeTiles} />
            <TileGroup title="Consistency" tiles={consistencyTiles} />
          </div>

          {sessions.length > 0 ? (
            <RecordsStrip
              bestDay={bestDay}
              bestDayLabel={bestDay ? formatSessionLabel(bestDay.key) : ""}
              longestStreak={longestStreak}
              longestSession={longestSession}
              longestSessionTitle={longestSession ? titleOf(longestSession.bookId) : ""}
            />
          ) : null}

          {showHeatmap ? (
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 [&>*]:mt-0 [&>*]:min-w-0">
              <ConsistencyHeatmap
                days={heatmap.days}
                padStart={heatmap.padStart}
                selectedKey={selection?.key ?? null}
                onSelect={(key) =>
                  toggleSelection({
                    key,
                    start: key,
                    end: key + DAY_MS,
                    label: new Date(key).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
                  })
                }
              />
              <RhythmBars weekdays={weekdays} rangeLabel={range.label} />
            </div>
          ) : (
            <RhythmBars weekdays={weekdays} rangeLabel={range.label} />
          )}

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 [&>*]:mt-0 [&>*]:min-w-0">
            <BookBreakdown rows={bookRows} rangeLabel={range.label} />
            <GenreShares genres={genres} totalBooks={activeBookIds.size} rangeLabel={range.label} />
          </div>

          {lifetime.hasHistory ? (
            <AllTimeStrip totals={lifetime} bestStreak={longestStreak} />
          ) : null}

          <section
            aria-label={selection ? `Sessions, ${selection.label}` : "Recent sessions"}
            className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
                {selection ? selection.label : "Recent Sessions"}
              </h2>
              {selection ? (
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[11.5px] font-medium text-ink-600 transition-colors active:bg-cream-200"
                >
                  Show recent
                </button>
              ) : (
                <p className="text-[12px] tabular-nums text-ink-400">{range.label}</p>
              )}
            </div>
            {shownSessions.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2.5">
                {shownSessions.map((s) => (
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
            ) : selection ? (
              <p className="py-4 text-center text-[13px] text-ink-600">
                No sessions in this selection — tap another bar to explore.
              </p>
            ) : (
              <div className="py-4 text-center">
                <p className="text-[13px] text-ink-600">
                  No sessions {range.label === "This week" ? "this week" : `in ${range.label}`} — open a book and start one.
                </p>
                <Link
                  href="/library"
                  className="mt-2.5 inline-block rounded-full border border-line px-4 py-2 text-[12.5px] font-medium text-ink-900 transition-colors active:bg-cream-200"
                >
                  Open your library
                </Link>
              </div>
            )}
          </section>

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            Slow reading is still reading.
          </p>
        </main>
      </div>

      <BottomNav active="stats" />
    </div>
  );
}
