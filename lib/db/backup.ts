/**
 * On-device JSON backup (Phase 6): versioned export plus last-write-wins
 * restore. The export carries full Book/Session objects (palettes,
 * enrichment, progress) with per-row updated_at clocks; restores merge by
 * id so re-importing never clobbers newer rows. Cover/ebook OPFS bytes are
 * NOT included (per-origin cache + re-attachable files); cover *URLs* are,
 * so images re-resolve on demand.
 *
 * Browser-only (reads/writes through the repository → worker or leader
 * proxy). Pure helpers (isDeviceBackup, selectWinners) are testable in node.
 */

import type { Book, ReadingSession } from "@/data/books";
import { normalizeBookAxes } from "@/data/books";
import type { SyncBook, SyncSession } from "@/lib/sync/protocol";
import type { ActiveSessionRow } from "./repository";
import {
  bulkUpsertSyncBooks,
  bulkUpsertSyncSessions,
  getActiveSessionRow,
  getLiveLocalBookIds,
  getLocalBookClocks,
  getLocalSessionClocks,
  listBooks,
  listSessions,
  setActiveSessionRow,
} from "./repository";

/** Bump when the backup shape changes (old files stay readable if known). */
export const BACKUP_VERSION = 1;

export interface DeviceBackup {
  app: "bookkeeper";
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  books: Book[];
  sessions: ReadingSession[];
  active: ActiveSessionRow | null;
  clocks: { books: Record<string, number>; sessions: Record<string, number> };
}

export interface RestoreCounts {
  books: { restored: number; skipped: number; failed: number };
  sessions: { restored: number; skipped: number; failed: number };
  activeRestored: boolean;
  /** Rows that failed validation and were left out of the restore. */
  unreadable: number;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isNonEmptyStr(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

function isValidBackupBook(v: unknown): v is Book {
  return (
    isRecord(v) && isNonEmptyStr(v.id) && typeof v.title === "string" && typeof v.author === "string"
  );
}

function isValidBackupSession(v: unknown): v is ReadingSession {
  return (
    isRecord(v) &&
    isNonEmptyStr(v.id) &&
    isNonEmptyStr(v.bookId) &&
    isFiniteNum(v.fromPage) &&
    isFiniteNum(v.toPage) &&
    isFiniteNum(v.minutes) &&
    isFiniteNum(v.createdAt)
  );
}

function isValidBackupActive(v: unknown): v is ActiveSessionRow {
  return (
    isRecord(v) &&
    isNonEmptyStr(v.bookId) &&
    isFiniteNum(v.startedAt) &&
    isFiniteNum(v.startPage)
  );
}

/**
 * Top-level shape check for a restore candidate. Row-level validation
 * happens in restoreDeviceBackup (bad rows are skipped + counted, not
 * fatal — after data loss, salvaging most beats rejecting all).
 */
export function isDeviceBackup(v: unknown): v is DeviceBackup {
  if (!isRecord(v)) return false;
  if (v.app !== "bookkeeper" || v.version !== BACKUP_VERSION) return false;
  if (typeof v.exportedAt !== "string") return false;
  if (!Array.isArray(v.books) || !Array.isArray(v.sessions)) return false;
  if (v.active != null && !isRecord(v.active)) return false;
  if (v.clocks != null && !isRecord(v.clocks)) return false;
  return true;
}

/** Read the whole on-device library into a versioned backup payload. */
export async function buildDeviceBackup(): Promise<DeviceBackup> {
  const [books, sessions, active, bookClocks, sessionClocks] = await Promise.all([
    listBooks(),
    listSessions(),
    getActiveSessionRow(),
    getLocalBookClocks(),
    getLocalSessionClocks(),
  ]);
  return {
    app: "bookkeeper",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    books,
    sessions,
    active,
    clocks: {
      books: Object.fromEntries(bookClocks),
      sessions: Object.fromEntries(sessionClocks),
    },
  };
}

/**
 * Last-write-wins pick: unknown ids always win (pure adds); known ids win
 * only when the backup clock is strictly newer. A known id with a missing
 * or non-newer backup clock is skipped — restores never clobber.
 */
export function selectWinners<T extends { id: string }>(
  localClocks: Map<string, number>,
  items: T[],
  clocks: Record<string, number> | undefined,
): { winners: T[]; skipped: number } {
  const winners: T[] = [];
  let skipped = 0;
  for (const item of items) {
    const local = localClocks.get(item.id);
    if (local == null) {
      winners.push(item);
      continue;
    }
    const incoming = clocks?.[item.id];
    if (isFiniteNum(incoming) && incoming > local) winners.push(item);
    else skipped += 1;
  }
  return { winners, skipped };
}

function bookToSyncBook(book: Book, clock: number): SyncBook {
  // Fold any legacy axes (hand-edited files) before writing; loan gating
  // happens in the repository column mapper.
  const axes = normalizeBookAxes(book.status, book.ownership);
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    status: axes.status,
    ownership: axes.ownership ?? null,
    loanName: typeof book.loanName === "string" ? book.loanName : null,
    loanDate: isFiniteNum(book.loanDate) ? book.loanDate : null,
    loanReturnBy: isFiniteNum(book.loanReturnBy) ? book.loanReturnBy : null,
    kind: book.kind === "ebook" ? "ebook" : "physical",
    localFileId: typeof book.localFileId === "string" ? book.localFileId : null,
    genre: typeof book.genre === "string" ? book.genre : "",
    totalPages: isFiniteNum(book.totalPages) ? Math.floor(book.totalPages) : 0,
    currentPage: isFiniteNum(book.currentPage) ? Math.floor(book.currentPage) : 0,
    addedAt: typeof book.addedAt === "string" ? book.addedAt : "",
    addedOrder: isFiniteNum(book.addedOrder) ? book.addedOrder : 0,
    finishedMonth: isFiniteNum(book.finishedMonth) ? book.finishedMonth : null,
    coverUrl: typeof book.coverUrl === "string" ? book.coverUrl : null,
    publishYear: isFiniteNum(book.publishYear) ? book.publishYear : null,
    detailsJson: book.details ? JSON.stringify(book.details) : null,
    coverJson: JSON.stringify(book.cover ?? {}),
    updatedAt: clock,
    deletedAt: null,
  };
}

function sessionToSyncSession(session: ReadingSession, clock: number): SyncSession {
  return {
    id: session.id,
    bookId: session.bookId,
    fromPage: Math.floor(session.fromPage),
    toPage: Math.floor(session.toPage),
    pages: Math.floor(session.pages),
    minutes: Math.floor(session.minutes),
    createdAt: session.createdAt,
    updatedAt: clock,
    deletedAt: null,
  };
}

/**
 * Merge a backup into the on-device library: books first (parents before
 * children), orphan sessions dropped, live timer never clobbered by a stale
 * backup one. Reports restored/skipped/failed per table.
 */
export async function restoreDeviceBackup(
  backup: DeviceBackup,
  onProgress?: (done: number, total: number) => void,
): Promise<RestoreCounts> {
  let unreadable = 0;
  const books: Book[] = [];
  for (const b of backup.books) {
    if (isValidBackupBook(b)) books.push(b);
    else unreadable += 1;
  }
  const sessions: ReadingSession[] = [];
  for (const s of backup.sessions ?? []) {
    if (isValidBackupSession(s)) sessions.push(s);
    else unreadable += 1;
  }
  const active =
    backup.active != null && isValidBackupActive(backup.active) ? backup.active : null;
  if (backup.active != null && !active) unreadable += 1;

  const [bookClocks, sessionClocks, liveIds, localActive] = await Promise.all([
    getLocalBookClocks(),
    getLocalSessionClocks(),
    getLiveLocalBookIds(),
    getActiveSessionRow(),
  ]);

  const bookPick = selectWinners(bookClocks, books, backup.clocks?.books);
  const restoredBookIds = new Set(bookPick.winners.map((b) => b.id));
  // Sessions need a live home: a live local book or a book restored above.
  // (Tombstoned parents stay tombstoned — their history is gone with them.)
  const sessionPick = selectWinners(sessionClocks, sessions, backup.clocks?.sessions);
  const homed = sessionPick.winners.filter((s) => liveIds.has(s.bookId) || restoredBookIds.has(s.bookId));
  const orphaned = sessionPick.winners.length - homed.length;

  const total = bookPick.winners.length + homed.length;
  let done = 0;
  const bump = (chunkDone: number) => {
    done += chunkDone;
    onProgress?.(Math.min(done, total), total);
  };
  // Progress callbacks report cumulative chunk sizes; convert to deltas.
  let bookReported = 0;
  const bookRes = await bulkUpsertSyncBooks(
    bookPick.winners.map((b) =>
      bookToSyncBook(b, backup.clocks?.books?.[b.id] ?? Date.now()),
    ),
    total > 0
      ? (d) => {
          bump(d - bookReported);
          bookReported = d;
        }
      : undefined,
  );
  let sessionReported = 0;
  const sessionRes = await bulkUpsertSyncSessions(
    homed.map((s) => sessionToSyncSession(s, backup.clocks?.sessions?.[s.id] ?? Date.now())),
    total > 0
      ? (d) => {
          bump(d - sessionReported);
          sessionReported = d;
        }
      : undefined,
  );

  // A backup timer is stale by definition — only fill an empty slot, and
  // only when its book actually exists after the restore.
  let activeRestored = false;
  if (active && !localActive && (liveIds.has(active.bookId) || restoredBookIds.has(active.bookId))) {
    try {
      await setActiveSessionRow(active);
      activeRestored = true;
    } catch {
      // Timer restore is a nicety; the shelf above already succeeded.
    }
  }

  return {
    books: { restored: bookRes.inserted, skipped: bookPick.skipped, failed: bookRes.failed },
    sessions: {
      restored: sessionRes.inserted,
      skipped: sessionPick.skipped + orphaned,
      failed: sessionRes.failed,
    },
    activeRestored,
    unreadable,
  };
}
