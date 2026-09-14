/**
 * Two independent axes:
 * - `status`: where the book is in your reading life.
 * - `ownership`: whether you have it / want to get it (optional — a
 *   borrowed or subscription book is neither owned nor wanted).
 *
 * A book can be "Want to Read" *and* "Owned" at the same time, which the
 * old single status ("want-to-buy" / "already-bought") could not express.
 */
export type BookStatus = "want-to-read" | "reading" | "read";

/**
 * Physical or digital. Ebooks carry `localFileId` pointing at the imported
 * EPUB/PDF bytes in OPFS (`local-books/<id>.bin`) — the bytes never sync,
 * only the id string does, so another device shows the ebook but must attach
 * its own copy of the file before reading.
 */
export type BookKind = "physical" | "ebook";

/**
 * - `owned`: you have it. `want-to-buy`: you want to get it.
 * - `lent`: you lent YOUR copy to someone (it's away).
 * - `borrowed`: you borrowed it from someone (it's due back).
 * Absent = neither (subscription, library book with no record, unknown).
 */
export type Ownership = "owned" | "want-to-buy" | "lent" | "borrowed";

export interface BookDetails {
  /** e.g. "/works/OL123W" */
  workKey?: string | null;
  workUrl?: string | null;
  description?: string | null;
  subjects?: string[];
  ratingAverage?: number | null;
  ratingCount?: number | null;
  /** epoch ms of the last successful fetch */
  fetchedAt?: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  /** Absent = neither owned nor wanted (borrowed, subscription, unknown). */
  ownership?: Ownership;
  /** Physical books sit on a shelf; ebooks open in the built-in reader. */
  kind: BookKind;
  /** OPFS stem of the imported EPUB/PDF (ebooks only). */
  localFileId?: string;
  /** Who the book was lent to / borrowed from (only for lent/borrowed). */
  loanName?: string;
  /** Epoch ms the book changed hands (only for lent/borrowed). */
  loanDate?: number;
  /** Epoch ms it should be back by — optional (only for lent/borrowed). */
  loanReturnBy?: number;
  genre: string;
  totalPages: number;
  currentPage: number;
  addedAt: string; // display string, e.g. "Feb 12"
  addedOrder: number; // higher = more recent
  /** 0-based month the book was finished (this year). Set for read books. */
  finishedMonth?: number;
  /** Real cover image (e.g. from Open Library) — falls back to typographic cover. */
  coverUrl?: string;
  /** First-publish year from Open Library (stored so we never refetch). */
  publishYear?: number | null;
  /** Open Library enrichment, fetched once on demand and cached on the book. */
  details?: BookDetails | null;
  cover: {
    bg: string;
    band: string;
    ink: string;
    sub: string;
    motif: "columns" | "orbit" | "waves" | "sun" | "grid" | "arch";
    smallCapsTop?: string;
  };
}

export const STATUS_LABEL: Record<BookStatus, string> = {
  reading: "Reading",
  read: "Read",
  "want-to-read": "Want to Read",
};

export const OWNERSHIP_LABEL: Record<Ownership, string> = {
  owned: "Owned",
  "want-to-buy": "Want to Buy",
  lent: "Lent Out",
  borrowed: "Borrowed",
};

export const KIND_LABEL: Record<BookKind, string> = {
  physical: "Physical",
  ebook: "Ebook",
};

export function getStatusCounts(list: Book[]): Record<BookStatus, number> {
  return {
    read: list.filter((b) => b.status === "read").length,
    reading: list.filter((b) => b.status === "reading").length,
    "want-to-read": list.filter((b) => b.status === "want-to-read").length,
  };
}

export function getOwnershipCounts(list: Book[]): Record<Ownership, number> {
  return {
    owned: list.filter((b) => b.ownership === "owned").length,
    "want-to-buy": list.filter((b) => b.ownership === "want-to-buy").length,
    lent: list.filter((b) => b.ownership === "lent").length,
    borrowed: list.filter((b) => b.ownership === "borrowed").length,
  };
}

/**
 * Fold any legacy single-status value into the two axes. Old exports and
 * old on-device rows carry "want-to-buy" / "already-bought" as `status`:
 * those become Want to Read + an ownership flag. Unknown values fall back
 * to Want to Read with no ownership rather than dropping the book.
 */
export function normalizeBookAxes(
  status: unknown,
  ownership: unknown,
): { status: BookStatus; ownership?: Ownership } {
  const own: Ownership | undefined =
    ownership === "owned" ||
    ownership === "want-to-buy" ||
    ownership === "lent" ||
    ownership === "borrowed"
      ? ownership
      : undefined;
  if (status === "reading" || status === "read" || status === "want-to-read") {
    return own ? { status, ownership: own } : { status };
  }
  if (status === "want-to-buy") return { status: "want-to-read", ownership: "want-to-buy" };
  if (status === "already-bought") return { status: "want-to-read", ownership: "owned" };
  return own ? { status: "want-to-read", ownership: own } : { status: "want-to-read" };
}

/** True when the loan fields (who/when/due) apply to this ownership. */
export function hasLoan(ownership: Ownership | undefined): boolean {
  return ownership === "lent" || ownership === "borrowed";
}

/** "2026-09-13" for `<input type="date">` from epoch ms (local time). */
export function toDateInputValue(ms: number | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Start of the local day containing `ts` (midnight). */
function startOfToday(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** True when a lent/borrowed book is past its return-by date. */
export function isOverdue(book: Pick<Book, "ownership" | "loanReturnBy">, now = Date.now()): boolean {
  if (!hasLoan(book.ownership) || book.loanReturnBy == null || !Number.isFinite(book.loanReturnBy)) {
    return false;
  }
  return book.loanReturnBy < startOfToday(now);
}

/** True when the return-by date is within `withinDays` (and not yet overdue). */
export function isDueSoon(
  book: Pick<Book, "ownership" | "loanReturnBy">,
  now = Date.now(),
  withinDays = 3,
): boolean {
  if (!hasLoan(book.ownership) || book.loanReturnBy == null || !Number.isFinite(book.loanReturnBy)) {
    return false;
  }
  const today = startOfToday(now);
  const diff = book.loanReturnBy - today;
  return diff >= 0 && diff <= withinDays * 86_400_000;
}

/** Whole days past the return-by date (0 when not overdue). */
export function overdueDays(
  book: Pick<Book, "ownership" | "loanReturnBy">,
  now = Date.now(),
): number {
  if (!isOverdue(book, now) || book.loanReturnBy == null) return 0;
  return Math.max(
    1,
    Math.round((startOfToday(now) - startOfToday(book.loanReturnBy)) / 86_400_000),
  );
}

/** 0–1 reading progress (0 when the page count is unknown). */
export function getBookProgress(
  book: Pick<Book, "currentPage" | "totalPages">,
): number {
  if (!book.totalPages || book.totalPages <= 0) return 0;
  return Math.min(1, Math.max(0, book.currentPage / book.totalPages));
}

/**
 * Normalise a title/author for duplicate comparison: lowercase, collapse
 * whitespace, drop punctuation (so "Harry Potter!" matches "harry potter").
 */
function normTitleAuthor(v: string): string {
  return v
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Books already on the shelf that look like the title/author being added.
 * Exact title+author matches come first, then title-only matches (e.g. a
 * different edition or a blank author field). Empty titles never match.
 */
export function findDuplicates(
  list: Book[],
  title: string,
  author: string,
): Book[] {
  const t = normTitleAuthor(title);
  if (!t) return [];
  const a = normTitleAuthor(author);
  const exact: Book[] = [];
  const titleOnly: Book[] = [];
  for (const b of list) {
    if (normTitleAuthor(b.title) !== t) continue;
    if (a && normTitleAuthor(b.author) === a) exact.push(b);
    else titleOnly.push(b);
  }
  return [...exact, ...titleOnly];
}

/** Epoch ms (local midnight) from a "yyyy-mm-dd" date input; undefined when blank. */
export function fromDateInputValue(v: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return undefined;
  const ms = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isFinite(ms) ? ms : undefined;
}

/** Calm short date: "Sep 13" (with year when not this year). */
export function formatLoanDate(ms: number | undefined, now = Date.now()): string {
  if (ms == null || !Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return d.getFullYear() === new Date(now).getFullYear()
    ? label
    : `${label}, ${d.getFullYear()}`;
}

export function getCurrentlyReading(list: Book[]): Book[] {
  return list.filter((b) => b.status === "reading");
}

export function getWantToRead(list: Book[]): Book[] {
  return list.filter((b) => b.status === "want-to-read");
}

export function getRecentlyAdded(list: Book[], n = 4): Book[] {
  return [...list].sort((a, b) => b.addedOrder - a.addedOrder).slice(0, n);
}

export function getSessionPages(sessions: ReadingSession[]): number {
  return sessions.reduce((sum, s) => sum + Math.max(0, s.pages), 0);
}

/**
 * Total pages read across the ledger.
 *
 * Session-aware: every logged session counts, even on unfinished books
 * (a 4-page session on a "reading" book shows up immediately). For books
 * marked "read", the contribution is the larger of the book's total and
 * its logged session pages, so finished books never double-count and
 * books finished without sessions (added as read, legacy imports) still
 * count their full length. With no sessions at all this falls back to
 * the legacy finished-books sum.
 */
export function getPagesRead(list: Book[], sessions: ReadingSession[] = []): number {
  if (sessions.length === 0) {
    return list.filter((b) => b.status === "read").reduce((sum, b) => sum + b.totalPages, 0);
  }
  const byBook = new Map<string, number>();
  for (const s of sessions) {
    byBook.set(s.bookId, (byBook.get(s.bookId) ?? 0) + Math.max(0, s.pages));
  }
  let total = 0;
  for (const b of list) {
    const logged = byBook.get(b.id) ?? 0;
    total += b.status === "read" ? Math.max(b.totalPages, logged) : logged;
  }
  return total;
}

/** Total minutes logged across all reading sessions. */
export function getMinutesRead(sessions: ReadingSession[]): number {
  return sessions.reduce((sum, s) => sum + Math.max(0, s.minutes), 0);
}

/** "1h 5m" / "45m" / "0m" — compact reading-time label for stat tiles. */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h}h` : `${h}h ${rest}m`;
}

function startOfDayTs(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Consecutive-day reading streak ending today (or yesterday when today
 * has no session yet). 0 when neither today nor yesterday was active.
 */
export function getReadingStreak(sessions: ReadingSession[], now = Date.now()): number {
  if (sessions.length === 0) return 0;
  const DAY = 86_400_000;
  const days = new Set(sessions.map((s) => startOfDayTs(s.createdAt)));
  const today = startOfDayTs(now);
  let cursor = days.has(today) ? today : today - DAY;
  if (!days.has(cursor)) return 0;
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= DAY;
  }
  return streak;
}

export interface DayActivity {
  key: number; // start-of-day timestamp
  dayInitial: string; // "M", "T", …
  monthDay: string; // "Sep 10"
  pages: number;
  minutes: number;
  isToday: boolean;
}

/** Pages/minutes per day for the last `days` days (oldest first). */
export function getLastDaysActivity(
  sessions: ReadingSession[],
  days = 7,
  now = Date.now(),
): DayActivity[] {
  const today = startOfDayTs(now);
  const DAY = 86_400_000;
  const out: DayActivity[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = today - i * DAY;
    const d = new Date(key);
    out.push({
      key,
      dayInitial: d.toLocaleDateString("en-US", { weekday: "narrow" }),
      monthDay: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      pages: 0,
      minutes: 0,
      isToday: i === 0,
    });
  }
  const byDay = new Map(out.map((d) => [d.key, d]));
  for (const s of sessions) {
    const slot = byDay.get(startOfDayTs(s.createdAt));
    if (slot) {
      slot.pages += Math.max(0, s.pages);
      slot.minutes += Math.max(0, s.minutes);
    }
  }
  return out;
}

/** Pages logged today (midnight to now). */
export function getPagesToday(sessions: ReadingSession[], now = Date.now()): number {
  const today = startOfDayTs(now);
  return sessions
    .filter((s) => startOfDayTs(s.createdAt) === today)
    .reduce((sum, s) => sum + Math.max(0, s.pages), 0);
}

/** Books finished per month (Jan–Dec), from `finishedMonth` on read books. */
export function getBooksFinishedByMonth(list: Book[]): number[] {
  const months = Array(12).fill(0) as number[];
  for (const b of list) {
    if (b.status === "read" && b.finishedMonth != null && b.finishedMonth >= 0 && b.finishedMonth < 12) {
      months[b.finishedMonth] += 1;
    }
  }
  return months;
}

/** Genre counts across the whole ledger, sorted most-read first. */
export function getGenreCounts(list: Book[]): { genre: string; count: number }[] {
  const map = new Map<string, number>();
  for (const b of list) {
    map.set(b.genre, (map.get(b.genre) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre));
}

export interface ReadingSession {
  id: string;
  bookId: string;
  fromPage: number;
  toPage: number;
  pages: number;
  minutes: number;
  createdAt: number; // epoch ms
}

/** Calm relative label for a session timestamp: Today / Yesterday / "Sep 10". */
export function formatSessionLabel(ts: number, now = Date.now()): string {
  const DAY = 86_400_000;
  const startOfDay = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const diff = Math.round((startOfDay(now) - startOfDay(ts)) / DAY);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  const d = new Date(ts);
  const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return d.getFullYear() === new Date(now).getFullYear()
    ? label
    : `${label}, ${d.getFullYear()}`;
}

// ---------------------------------------------------------------------------
// Stats time ranges: one selector drives every section of the Stats page.
// "week" = last 7 days, "month" = current calendar month, "year" = Jan 1 to
// now, "custom" = any calendar month (month 0-11 + full year).
// ---------------------------------------------------------------------------

export type StatsRangeKey = "week" | "month" | "year" | "custom";

export interface StatsRange {
  key: StatsRangeKey;
  /** Inclusive start (epoch ms). */
  start: number;
  /** Exclusive end (epoch ms); equals `now` for ranges ending today. */
  end: number;
  /** Short label for headings, e.g. "This week" or "Sep 2026". */
  label: string;
  /** Whole days the range spans (min 1) — denominator for averages. */
  days: number;
}

const DAY_MS = 86_400_000;

export function resolveStatsRange(
  key: StatsRangeKey,
  opts: { customMonth?: number; customYear?: number; now?: number } = {},
): StatsRange {
  const now = opts.now ?? Date.now();
  const today = startOfDayTs(now);
  if (key === "week") {
    const start = today - 6 * DAY_MS;
    return { key, start, end: now, label: "This week", days: 7 };
  }
  if (key === "year") {
    const start = new Date(new Date(now).getFullYear(), 0, 1).getTime();
    const days = Math.max(1, Math.round((now - start) / DAY_MS));
    return { key, start, end: now, label: "This year", days };
  }
  // "month" = current calendar month; "custom" = the picked month.
  const d = new Date(now);
  const month = key === "custom" ? (opts.customMonth ?? d.getMonth()) : d.getMonth();
  const year = key === "custom" ? (opts.customYear ?? d.getFullYear()) : d.getFullYear();
  const start = new Date(year, month, 1).getTime();
  const monthEnd = new Date(year, month + 1, 1).getTime();
  const isCurrentMonth = month === d.getMonth() && year === d.getFullYear();
  const end = isCurrentMonth ? now : monthEnd;
  const label =
    key === "custom" || !isCurrentMonth
      ? new Date(year, month, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" })
      : "This month";
  const days = Math.max(1, Math.round((end - start) / DAY_MS));
  return { key, start, end, label, days };
}

/** Sessions logged inside the range (oldest first). */
export function sessionsInRange(sessions: ReadingSession[], range: StatsRange): ReadingSession[] {
  return sessions
    .filter((s) => s.createdAt >= range.start && s.createdAt < range.end)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Books finished inside the range. A book finished through a tracked
 * session uses that session's timestamp; a book finished without sessions
 * (added as read) falls back to `finishedMonth`, which is month-precision
 * — it counts for month/year ranges but never for the 7-day range.
 */
export function finishedBooksInRange(
  books: Book[],
  sessions: ReadingSession[],
  range: StatsRange,
): Book[] {
  const rangeMonth = new Date(range.start).getMonth();
  const rangeYear = new Date(range.start).getFullYear();
  const nowYear = new Date(range.end).getFullYear();
  return books.filter((b) => {
    if (b.status !== "read") return false;
    const finishHits = sessions.filter(
      (s) => s.bookId === b.id && b.totalPages > 0 && s.toPage >= b.totalPages,
    );
    if (finishHits.length > 0) {
      const finishedAt = Math.min(...finishHits.map((s) => s.createdAt));
      return finishedAt >= range.start && finishedAt < range.end;
    }
    // No tracked finish — month precision only.
    if (b.finishedMonth == null) return range.key === "year";
    if (range.key === "week") return false;
    if (range.key === "year") return true;
    // Month/custom: finishedMonth carries no year, so it only matches the
    // current year; a custom range in another year can't be verified.
    return b.finishedMonth === rangeMonth && rangeYear === nowYear;
  });
}

/**
 * Pages read inside the range: logged session pages plus, for books
 * finished in-range with no sessions there, their full length (added-as-
 * read without tracking). Never double-counts.
 */
export function getPagesInRange(
  books: Book[],
  sessions: ReadingSession[],
  range: StatsRange,
): number {
  const inRange = sessionsInRange(sessions, range);
  const withSessions = new Set(inRange.map((s) => s.bookId));
  let total = inRange.reduce((sum, s) => sum + Math.max(0, s.pages), 0);
  for (const b of finishedBooksInRange(books, sessions, range)) {
    if (!withSessions.has(b.id)) total += Math.max(0, b.totalPages);
  }
  return total;
}

/** Distinct days with at least one session inside the range. */
export function getActiveDays(sessions: ReadingSession[], range: StatsRange): number {
  return new Set(sessionsInRange(sessions, range).map((s) => startOfDayTs(s.createdAt))).size;
}

/** One bar per calendar day from range start to range end (oldest first). */
export function getRangeDaysActivity(
  sessions: ReadingSession[],
  range: StatsRange,
  now = Date.now(),
): DayActivity[] {
  const out: DayActivity[] = [];
  const today = startOfDayTs(now);
  for (let key = startOfDayTs(range.start); key < range.end; key += DAY_MS) {
    const d = new Date(key);
    out.push({
      key,
      dayInitial: d.toLocaleDateString("en-US", { weekday: "narrow" }),
      monthDay: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      pages: 0,
      minutes: 0,
      isToday: key === today,
    });
  }
  // A range ending "now" mid-day still needs today's slot.
  if (out.length === 0 || out[out.length - 1].key !== today) {
    if (range.end >= today && startOfDayTs(range.start) <= today) {
      const d = new Date(today);
      out.push({
        key: today,
        dayInitial: d.toLocaleDateString("en-US", { weekday: "narrow" }),
        monthDay: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        pages: 0,
        minutes: 0,
        isToday: true,
      });
    }
  }
  const byDay = new Map(out.map((slot) => [slot.key, slot]));
  for (const s of sessions) {
    const slot = byDay.get(startOfDayTs(s.createdAt));
    if (slot) {
      slot.pages += Math.max(0, s.pages);
      slot.minutes += Math.max(0, s.minutes);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stats revamp: comparisons, records, rhythm, heatmap, per-book and lifetime.
// All pure derivations from sessions + books — no new stored data.
// ---------------------------------------------------------------------------

/**
 * The period immediately before `range`, for period-over-period deltas.
 * week → the prior 7 days; month/custom → the prior calendar month;
 * year → Jan 1 through today's date of the previous year (YTD parity).
 */
export function previousStatsRange(range: StatsRange, now = Date.now()): StatsRange {
  if (range.key === "week") {
    const end = range.start;
    return { key: "week", start: end - 7 * DAY_MS, end, label: "Last week", days: 7 };
  }
  if (range.key === "year") {
    const d = new Date(now);
    const prevYear = d.getFullYear() - 1;
    const start = new Date(prevYear, 0, 1).getTime();
    const end = new Date(prevYear, d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime() + 1;
    const days = Math.max(1, Math.round((end - start) / DAY_MS));
    return { key: "year", start, end, label: "Same time last year", days };
  }
  // month/custom: the calendar month before the range's month.
  const s = new Date(range.start);
  const start = new Date(s.getFullYear(), s.getMonth() - 1, 1).getTime();
  const end = range.start;
  const label = new Date(start).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const days = Math.max(1, Math.round((end - start) / DAY_MS));
  return { key: "month", start, end, label, days };
}

/**
 * Signed percent change ("+18%", "-12%", "±0%"), or null when the previous
 * period has no baseline (delta chips hide instead of showing infinities).
 */
export function formatDelta(current: number, previous: number): string | null {
  if (previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return "±0%";
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

/** Longest run of consecutive active days across all history. */
export function getLongestStreak(sessions: ReadingSession[]): number {
  const days = [...new Set(sessions.map((s) => startOfDayTs(s.createdAt)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = -1;
  for (const day of days) {
    run = day === prev + DAY_MS ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

export interface BestDay {
  key: number; // start-of-day timestamp
  pages: number;
  minutes: number;
}

/** The single highest-pages day across all history (null when no sessions). */
export function getBestDay(sessions: ReadingSession[]): BestDay | null {
  if (sessions.length === 0) return null;
  const byDay = new Map<number, BestDay>();
  for (const s of sessions) {
    const key = startOfDayTs(s.createdAt);
    const slot = byDay.get(key) ?? { key, pages: 0, minutes: 0 };
    slot.pages += Math.max(0, s.pages);
    slot.minutes += Math.max(0, s.minutes);
    byDay.set(key, slot);
  }
  let best: BestDay | null = null;
  for (const slot of byDay.values()) {
    if (!best || slot.pages > best.pages) best = slot;
  }
  return best;
}

export interface LongestSessionInfo {
  minutes: number;
  pages: number;
  bookId: string;
  createdAt: number;
}

/** The longest single session by minutes (null when no timed sessions). */
export function getLongestSession(sessions: ReadingSession[]): LongestSessionInfo | null {
  let best: LongestSessionInfo | null = null;
  for (const s of sessions) {
    if (s.minutes <= 0) continue;
    if (!best || s.minutes > best.minutes) {
      best = { minutes: s.minutes, pages: Math.max(0, s.pages), bookId: s.bookId, createdAt: s.createdAt };
    }
  }
  return best;
}

export interface WeekdayPages {
  weekday: string; // "Sun" … "Sat"
  pages: number;
}

/** Pages aggregated by weekday (Sunday first) for the given sessions. */
export function getWeekdayPages(sessions: ReadingSession[]): WeekdayPages[] {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const out = names.map((weekday) => ({ weekday, pages: 0 }));
  for (const s of sessions) {
    const idx = new Date(s.createdAt).getDay();
    out[idx].pages += Math.max(0, s.pages);
  }
  return out;
}

export interface WeekActivity {
  key: number; // Monday start-of-day timestamp
  weekLabel: string; // "Sep 7"
  pages: number;
  minutes: number;
  /** True for weeks after `now` — shown greyed out, never tappable. */
  future?: boolean;
}

/**
 * One cube per week (Monday-start) covering the range, for the year chart
 * where 365 daily bars would be untappable. For the year range the whole
 * calendar year is emitted, with not-yet-happened weeks flagged `future`.
 */
export function getWeeklyActivity(sessions: ReadingSession[], range: StatsRange): WeekActivity[] {
  const out: WeekActivity[] = [];
  const startDay = startOfDayTs(range.start);
  const mondayOffset = (new Date(startDay).getDay() + 6) % 7;
  for (let key = startDay - mondayOffset * DAY_MS; key < range.end; key += 7 * DAY_MS) {
    out.push({
      key,
      weekLabel: new Date(key).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      pages: 0,
      minutes: 0,
    });
  }
  const byWeek = new Map(out.map((w) => [w.key, w]));
  for (const s of sessions) {
    const day = startOfDayTs(s.createdAt);
    const monday = day - ((new Date(day).getDay() + 6) % 7) * DAY_MS;
    const slot = byWeek.get(monday);
    if (slot) {
      slot.pages += Math.max(0, s.pages);
      slot.minutes += Math.max(0, s.minutes);
    }
  }
  // Year view shows the whole calendar year at once: pad with the
  // not-yet-happened weeks so all 52/53 Monday slots render (greyed out).
  if (range.key === "year" && out.length > 0) {
    const yearEnd = new Date(new Date(range.start).getFullYear() + 1, 0, 1).getTime();
    for (let key = out[out.length - 1].key + 7 * DAY_MS; key < yearEnd; key += 7 * DAY_MS) {
      const slot: WeekActivity = {
        key,
        weekLabel: new Date(key).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        pages: 0,
        minutes: 0,
        future: true,
      };
      out.push(slot);
      byWeek.set(key, slot);
    }
  }
  return out;
}

export interface BookRangeStat {
  bookId: string;
  pages: number;
  minutes: number;
  finished: boolean;
}

/**
 * Per-book pages/minutes inside the range, with the same added-as-read
 * no-double-count rule as getPagesInRange. Sorted most pages first.
 */
export function getBookPagesInRange(
  books: Book[],
  sessions: ReadingSession[],
  range: StatsRange,
): BookRangeStat[] {
  const inRange = sessionsInRange(sessions, range);
  const finishedIds = new Set(finishedBooksInRange(books, sessions, range).map((b) => b.id));
  const byBook = new Map<string, BookRangeStat>();
  for (const s of inRange) {
    const slot = byBook.get(s.bookId) ?? { bookId: s.bookId, pages: 0, minutes: 0, finished: false };
    slot.pages += Math.max(0, s.pages);
    slot.minutes += Math.max(0, s.minutes);
    byBook.set(s.bookId, slot);
  }
  for (const b of finishedBooksInRange(books, sessions, range)) {
    const slot = byBook.get(b.id);
    if (!slot) {
      byBook.set(b.id, { bookId: b.id, pages: Math.max(0, b.totalPages), minutes: 0, finished: true });
    }
  }
  for (const slot of byBook.values()) {
    slot.finished = finishedIds.has(slot.bookId);
  }
  return [...byBook.values()].sort((a, b) => b.pages - a.pages);
}

export interface PaceStats {
  /** Rounded pages/hour across timed sessions (0 when none). */
  pagesPerHour: number;
  /** Rounded average session length in minutes. */
  avgSessionMinutes: number;
}

/** Reading pace inside the given (already ranged) sessions. */
export function getPaceStats(inRange: ReadingSession[]): PaceStats {
  if (inRange.length === 0) return { pagesPerHour: 0, avgSessionMinutes: 0 };
  const totalMinutes = inRange.reduce((sum, s) => sum + Math.max(0, s.minutes), 0);
  const timed = inRange.filter((s) => s.minutes > 0);
  const timedMinutes = timed.reduce((sum, s) => sum + Math.max(0, s.minutes), 0);
  const timedPages = timed.reduce((sum, s) => sum + Math.max(0, s.pages), 0);
  return {
    pagesPerHour: timedMinutes > 0 ? Math.round((timedPages / timedMinutes) * 60) : 0,
    avgSessionMinutes: Math.round(totalMinutes / inRange.length),
  };
}

export interface HeatmapDay {
  key: number; // start-of-day timestamp
  pages: number;
}

export interface HeatmapData {
  /** Oldest-first days ending today (max `days` entries). */
  days: HeatmapDay[];
  /** Empty cells to prepend so the first column starts on Monday. */
  padStart: number;
}

/** Last `days` days of activity for the consistency heatmap. */
export function getHeatmapDays(
  sessions: ReadingSession[],
  days = 112,
  now = Date.now(),
): HeatmapData {
  const today = startOfDayTs(now);
  const pagesByDay = new Map<number, number>();
  for (const s of sessions) {
    const key = startOfDayTs(s.createdAt);
    pagesByDay.set(key, (pagesByDay.get(key) ?? 0) + Math.max(0, s.pages));
  }
  const out: HeatmapDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = today - i * DAY_MS;
    out.push({ key, pages: pagesByDay.get(key) ?? 0 });
  }
  const padStart = (new Date(out[0].key).getDay() + 6) % 7;
  return { days: out, padStart };
}

/** Start-of-day of the earliest session (null when no sessions). */
export function getFirstSessionDay(sessions: ReadingSession[]): number | null {
  if (sessions.length === 0) return null;
  return Math.min(...sessions.map((s) => startOfDayTs(s.createdAt)));
}

export interface LifetimeTotals {
  booksFinished: number;
  pages: number;
  minutes: number;
  hasHistory: boolean;
}

/** All-time totals: every session plus added-as-read books without sessions. */
export function getLifetimeTotals(books: Book[], sessions: ReadingSession[]): LifetimeTotals {
  const withSessions = new Set(sessions.map((s) => s.bookId));
  const booksFinished = books.filter((b) => b.status === "read").length;
  let pages = sessions.reduce((sum, s) => sum + Math.max(0, s.pages), 0);
  for (const b of books) {
    if (b.status === "read" && !withSessions.has(b.id)) pages += Math.max(0, b.totalPages);
  }
  const minutes = sessions.reduce((sum, s) => sum + Math.max(0, s.minutes), 0);
  return { booksFinished, pages, minutes, hasHistory: sessions.length > 0 || booksFinished > 0 };
}
