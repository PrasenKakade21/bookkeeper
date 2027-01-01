/**
 * Push/pull wire protocol shared by the API routes and the sync engine.
 *
 * Clocks: `updatedAt`/`deletedAt` are epoch-ms. Last-write-wins on
 * `updatedAt`, compared both on the server (per-user) and on the client.
 * `detailsJson`/`coverJson` travel as pre-serialized JSON strings so the
 * server stays a dumb LWW store with no knowledge of Book internals.
 */

export interface SyncBook {
  id: string;
  title: string;
  author: string;
  status: string;
  /** "owned" | "want-to-buy" | null (neither). Pre-v2 payloads omit it. */
  ownership: string | null;
  /** Loan tracking (lent/borrowed only); null when unset. */
  loanName: string | null;
  loanDate: number | null;
  loanReturnBy: number | null;
  /** "ebook" | "physical" — pre-ebook payloads omit it (default physical). */
  kind: string | null;
  /** OPFS stem of the imported file (ebooks only); bytes never sync. */
  localFileId: string | null;
  genre: string;
  totalPages: number;
  currentPage: number;
  addedAt: string;
  addedOrder: number;
  finishedMonth: number | null;
  coverUrl: string | null;
  publishYear: number | null;
  detailsJson: string | null;
  coverJson: string;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SyncSession {
  id: string;
  bookId: string;
  fromPage: number;
  toPage: number;
  pages: number;
  minutes: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface PushBody {
  books: SyncBook[];
  sessions: SyncSession[];
}

export interface SyncCursor {
  updatedAt: number;
  id: string;
}

export interface PullBody {
  /** Return rows with updatedAt strictly greater than this. */
  since: number;
  /** Optional keyset cursors for paginating beyond SYNC_PAGE_LIMIT. */
  booksCursor?: SyncCursor;
  sessionsCursor?: SyncCursor;
  /** Optional flags to skip querying a table already drained during pagination. */
  includeBooks?: boolean;
  includeSessions?: boolean;
}

export interface PullResult {
  books: SyncBook[];
  sessions: SyncSession[];
  hasMoreBooks: boolean;
  hasMoreSessions: boolean;
  serverTime: number;
}

/** Abuse cap per push/pull payload (the ledger is tiny; this is generous). */
export const SYNC_PAGE_LIMIT = 500;
