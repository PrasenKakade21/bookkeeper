"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Book, BookKind, BookStatus, Ownership, ReadingSession } from "@/data/books";
import { normalizeBookAxes } from "@/data/books";
import { authClient } from "@/lib/auth-client";
import { dbInit } from "@/lib/db/client";
import {
  clearActiveSessionRow,
  getActiveSessionRow,
  insertBook,
  insertSession,
  listBooks,
  listSessions,
  setActiveSessionRow,
  softDeleteBook,
  updateBookRow,
} from "@/lib/db/repository";

const STORAGE_KEY = "bookkeeper:books:v1";
const SESSIONS_KEY = "bookkeeper:sessions:v1";
const ACTIVE_KEY = "bookkeeper:active-session:v1";

/** A reading session currently in progress (at most one at a time). */
export interface ActiveSession {
  bookId: string;
  startedAt: number; // epoch ms
  startPage: number;
}

export interface NewBookInput {
  title: string;
  author: string;
  status: BookStatus;
  ownership?: Ownership;
  /** "ebook" for books imported from a local EPUB/PDF file. */
  kind?: BookKind;
  /** OPFS stem of the imported file (ebooks only). */
  localFileId?: string;
  /** Who the book was lent to / borrowed from (only for lent/borrowed). */
  loanName?: string;
  /** Epoch ms the book changed hands (only for lent/borrowed). */
  loanDate?: number;
  /** Epoch ms it should be back by (only for lent/borrowed). */
  loanReturnBy?: number;
  genre: string;
  totalPages: number;
  coverUrl?: string;
  publishYear?: number | null;
}

export interface NewSessionInput {
  fromPage: number;
  toPage: number;
  minutes: number;
}

/** Open Library enrichment persisted onto a book (mirrors OpenLibraryInfo). */
export interface EnrichmentInfo {
  workKey?: string | null;
  workUrl?: string | null;
  coverUrl?: string | null;
  description?: string | null;
  subjects?: string[];
  firstPublishYear?: number | null;
  medianPages?: number | null;
  ratingAverage?: number | null;
  ratingCount?: number | null;
}

/** How the provider first populated the library on this run. */
export type LibrarySource =
  | "existing" // rows already in SQLite — a returning user
  | "imported" // migrated from the legacy localStorage ledger
  | "fresh" // brand-new install, empty shelf
  | "memory" // OPFS unavailable, in-memory fallback
  | null; // not loaded yet

interface BooksContextValue {
  books: Book[];
  sessions: ReadingSession[];
  activeSession: ActiveSession | null;
  /** False until the OPFS database has loaded (or failed over to memory). */
  ready: boolean;
  /** Set when the on-device DB is unavailable (e.g. second tab holds the lock). */
  dbError: string | null;
  /** How this run's library was first populated (null until ready). */
  dataSource: LibrarySource;
  addBook: (input: NewBookInput) => Promise<Book>;
  /** Bulk insert for library imports (one state update + progress). */
  bulkAddBooks: (inputs: BulkBookInput[], onProgress?: (done: number, total: number) => void) => Promise<Book[]>;
  updateBook: (id: string, patch: Partial<Book>) => Promise<void>;
  /** Permanently delete a book and its sessions (local + cloud). */
  deleteBook: (id: string) => Promise<void>;
  /** Persist Open Library enrichment onto a book (fills blanks only). */
  enrichBook: (id: string, info: EnrichmentInfo) => Promise<void>;
  getBook: (id: string) => Book | undefined;
  addSession: (bookId: string, input: NewSessionInput) => Promise<ReadingSession>;
  getSessions: (bookId: string) => ReadingSession[];
  startSession: (bookId: string, startPage: number) => Promise<void>;
  endActiveSession: () => Promise<void>;
  /** Re-read books/sessions/active session from the on-device DB. */
  refresh: () => Promise<void>;
}

const BooksContext = createContext<BooksContextValue | null>(null);

const AUTO_COVERS: Book["cover"][] = [
  { bg: "#eef2e8", band: "#435c46", ink: "#2b2a26", sub: "#6b675e", motif: "columns" },
  { bg: "#fdf3e3", band: "#9c6644", ink: "#3a2f22", sub: "#8a7a5c", motif: "sun" },
  { bg: "#e9eefb", band: "#4a5f8a", ink: "#26304a", sub: "#6b7a99", motif: "waves" },
  { bg: "#f6e8e8", band: "#9a5b5b", ink: "#3a2626", sub: "#8c6f6a", motif: "arch" },
  { bg: "#e5ddd0", band: "#6b675e", ink: "#2b2a26", sub: "#6b675e", motif: "grid" },
  { bg: "#dde5d3", band: "#4f6b56", ink: "#263026", sub: "#6b7565", motif: "orbit" },
];

const AUTO_MOTIFS: Book["cover"]["motif"][] = ["columns", "sun", "waves", "arch", "grid", "orbit"];

/** Palette preview for the Add Book screen (same assignment as `addBook`). */
export function previewCoverFor(title: string, author: string): Book["cover"] {
  const palette = AUTO_COVERS[(title.length + author.length) % AUTO_COVERS.length];
  return {
    ...palette,
    motif: AUTO_MOTIFS[title.length % AUTO_MOTIFS.length],
    smallCapsTop: (author.trim() || "Unknown").slice(0, 24),
  };
}

/** Extra per-book overrides for bulk imports (ordering, dates). */
export interface BulkBookInput extends NewBookInput {
  addedAt?: string;
  addedOrder?: number;
  finishedMonth?: number;
}

/** Shared construction for single adds and bulk imports. */
function buildBookFromInput(
  input: NewBookInput,
  overrides: { addedAt: string; addedOrder: number; finishedMonth?: number },
): Book {
  const title = input.title.trim();
  const palette = AUTO_COVERS[(title.length + input.author.length) % AUTO_COVERS.length];
  return {
    id: newId(),
    title,
    author: input.author.trim() || "Unknown",
    status: input.status,
    ownership: input.ownership,
    kind: input.kind ?? "physical",
    localFileId: input.kind === "ebook" ? input.localFileId : undefined,
    loanName: input.loanName,
    loanDate: input.loanDate,
    loanReturnBy: input.loanReturnBy,
    genre: input.genre || "Fiction",
    totalPages: Math.max(0, Math.floor(input.totalPages) || 0),
    currentPage:
      input.status === "read" ? Math.max(0, Math.floor(input.totalPages) || 0) : 0,
    addedAt: overrides.addedAt,
    addedOrder: overrides.addedOrder,
    finishedMonth: overrides.finishedMonth,
    coverUrl: input.coverUrl,
    publishYear: input.publishYear ?? null,
    cover: {
      ...palette,
      motif: AUTO_MOTIFS[title.length % AUTO_MOTIFS.length],
      smallCapsTop: (input.author.trim() || "Unknown").slice(0, 24),
    },
  };
}

function newId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // fall through to timestamp fallback
  }
  return `id-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

function isValidStored(value: unknown): value is Book[] {
  return (
    Array.isArray(value) &&
    value.every(
      (b) =>
        typeof b === "object" &&
        b !== null &&
        typeof (b as Book).id === "string" &&
        typeof (b as Book).title === "string",
    )
  );
}

/**
 * Fold legacy single-status backups (pre ownership-axis) into the two axes
 * so an old localStorage import never resurrects "want-to-buy" as a
 * reading status.
 */
function normalizeLegacyBooks(list: Book[]): Book[] {
  return list.map((b) => {
    const axes = normalizeBookAxes(
      (b as { status?: unknown }).status,
      (b as { ownership?: unknown }).ownership,
    );
    const next: Book = { ...b, status: axes.status };
    if (axes.ownership) next.ownership = axes.ownership;
    else delete next.ownership;
    return next;
  });
}

function isValidActiveSession(value: unknown): value is ActiveSession {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ActiveSession).bookId === "string" &&
    typeof (value as ActiveSession).startedAt === "number" &&
    typeof (value as ActiveSession).startPage === "number"
  );
}

function isValidStoredSessions(value: unknown): value is ReadingSession[] {
  return (
    Array.isArray(value) &&
    value.every(
      (s) =>
        typeof s === "object" &&
        s !== null &&
        typeof (s as ReadingSession).id === "string" &&
        typeof (s as ReadingSession).bookId === "string" &&
        typeof (s as ReadingSession).toPage === "number",
    )
  );
}

function readLocalStorageBackup(): {
  books: Book[] | null;
  sessions: ReadingSession[];
  active: ActiveSession | null;
} {
  let books: Book[] | null = null;
  let sessions: ReadingSession[] = [];
  let active: ActiveSession | null = null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidStored(parsed) && parsed.length > 0) books = parsed;
    }
    const rawSessions = window.localStorage.getItem(SESSIONS_KEY);
    if (rawSessions) {
      const parsed: unknown = JSON.parse(rawSessions);
      if (isValidStoredSessions(parsed)) sessions = parsed;
    }
    const rawActive = window.localStorage.getItem(ACTIVE_KEY);
    if (rawActive) {
      const parsedActive: unknown = JSON.parse(rawActive);
      if (isValidActiveSession(parsedActive)) active = parsedActive;
    }
  } catch {
    // Corrupt storage — caller falls back to sample data.
  }
  return { books, sessions, active };
}

function clearLocalStorageBackup(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(SESSIONS_KEY);
    window.localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Backup keys are best-effort; the DB is the source of truth now.
  }
}

export function BooksProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [ready, setReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<LibrarySource>(null);
  // False when the worker is unavailable (second-tab lock, crash): the
  // ledger keeps working in memory and writes skip persistence.
  const dbAvailable = useRef(true);

  // Load the OPFS ledger after mount (avoids SSR hydration mismatch).
  // First launch with an empty DB imports the legacy localStorage ledger
  // (brand-new installs simply start with an empty shelf).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await dbInit();
        const [storedBooks, storedSessions, storedActive] = await Promise.all([
          listBooks(),
          listSessions(),
          getActiveSessionRow(),
        ]);
        if (cancelled) return;
        if (storedBooks.length === 0) {
          const backup = readLocalStorageBackup();
          const initialBooks = normalizeLegacyBooks(backup.books ?? []);
          // An imported ledger brings its own sessions (possibly none);
          // a fresh install starts empty. Legacy sessions predate createdAt:
          // backfill it from append order (oldest first) so newest-first
          // display and all later sorts stay correct. Real timestamps dwarf
          // these indices, so legacy rows always sort below newer sessions.
          const initialSessions = (backup.books ? backup.sessions : []).map((s, i) => ({
            ...s,
            createdAt:
              typeof s.createdAt === "number" && Number.isFinite(s.createdAt)
                ? s.createdAt
                : i,
          }));
          const initialActive = backup.books ? backup.active : null;
          for (const b of initialBooks) {
            try {
              await insertBook(b);
            } catch {
              // Duplicate id from a raced import — the row is already there.
            }
          }
          for (const s of initialSessions) {
            try {
              await insertSession(s);
            } catch {
              // Orphan/duplicate seed — history is non-critical.
            }
          }
          if (initialActive) {
            try {
              await setActiveSessionRow(initialActive);
            } catch {
              // Non-critical.
            }
          }
          clearLocalStorageBackup();
          if (!cancelled) {
             
            setDataSource(backup.books ? "imported" : "fresh");
             
            setBooks(initialBooks);
            setSessions(initialSessions);
            setActiveSession(initialActive);
          }
        } else {
          if (!cancelled) {
             
            setDataSource("existing");
             
            setBooks(storedBooks);
            setSessions(storedSessions);
            setActiveSession(storedActive);
          }
        }
      } catch (e) {
        // OPFS unavailable (second tab holds the sahpool lock, private mode,
        // worker crash): run in memory so the app stays usable.
        if (!cancelled) {
          dbAvailable.current = false;
           
          setDataSource("memory");
           
          setDbError(
            e instanceof Error ? e.message : "The on-device library is unavailable.",
          );
          setBooks([]);
          setSessions([]);
          setActiveSession(null);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const addBook = useCallback(async (input: NewBookInput): Promise<Book> => {
    const book = buildBookFromInput(input, {
      addedAt: "Just now",
      addedOrder: Date.now(),
      finishedMonth: input.status === "read" ? new Date().getMonth() : undefined,
    });
    setBooks((prev) => [...prev, book]);
    if (dbAvailable.current) {
      try {
        await insertBook(book);
      } catch {
        // State already updated; a reload re-reads the DB.
      }
    }
    return book;
  }, []);

  /**
   * Bulk insert for library imports: one state update, sequential row
   * writes with periodic yields so the progress bar paints on large files.
   * Sync picks the rows up via updated_at like any other add.
   */
  const bulkAddBooks = useCallback(
    async (
      inputs: BulkBookInput[],
      onProgress?: (done: number, total: number) => void,
    ): Promise<Book[]> => {
      const books = inputs.map((input) =>
        buildBookFromInput(input, {
          addedAt: input.addedAt ?? "Just now",
          addedOrder: input.addedOrder ?? Date.now(),
          finishedMonth:
            input.finishedMonth ?? (input.status === "read" ? new Date().getMonth() : undefined),
        }),
      );
      setBooks((prev) => [...prev, ...books]);
      if (dbAvailable.current) {
        for (let i = 0; i < books.length; i++) {
          try {
            await insertBook(books[i]);
          } catch {
            // State already updated; a reload re-reads the DB.
          }
          if (i % 20 === 0 || i === books.length - 1) {
            onProgress?.(i + 1, books.length);
            await new Promise((r) => setTimeout(r, 0));
          }
        }
      } else {
        onProgress?.(books.length, books.length);
      }
      return books;
    },
    [],
  );

  const updateBook = useCallback(
    async (id: string, patch: Partial<Book>) => {
      const current = books.find((b) => b.id === id);
      const merged = current ? { ...current, ...patch } : null;
      setBooks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
      if (merged && dbAvailable.current) {
        try {
          await updateBookRow(merged);
        } catch {
          // Optimistic state stands; DB reconciles on next load.
        }
      }
    },
    [books],
  );

  const deleteBook = useCallback(
    async (id: string) => {
      // Ebooks own their imported file bytes — remove them so deleting the
      // book frees the megabytes (best-effort; the row tombstone is what
      // matters for sync).
      const doomed = books.find((b) => b.id === id);
      if (doomed?.kind === "ebook" && doomed.localFileId) {
        try {
          const { deleteLocalBookFiles } = await import("@/lib/localbooks/files");
          await deleteLocalBookFiles(doomed.localFileId);
          // Drop the internal file-registry entry too (the /read shelf is
          // gone — the registry now only serves the book reader).
          const { removeLocalBook } = await import("@/lib/localbooks/store");
          removeLocalBook(doomed.localFileId);
        } catch {
          // Byte cleanup is best-effort.
        }
      }
      // Optimistic: drop the book, its sessions, and a matching active timer.
      setBooks((prev) => prev.filter((b) => b.id !== id));
    setSessions((prev) => prev.filter((s) => s.bookId !== id));
    setActiveSession((prev) => (prev?.bookId === id ? null : prev));
    if (dbAvailable.current) {
      try {
        await softDeleteBook(id);
      } catch {
        // Optimistic state stands; the row reappears after reload.
      }
    }
    // Best-effort immediate server delete when signed in — otherwise the
    // tombstone propagates on the next sync.
    try {
      const s = await authClient.getSession();
      if (s.data) {
        await fetch(`/api/books/${encodeURIComponent(id)}`, { method: "DELETE" });
      }
    } catch {
      // Tombstone sync covers it.
    }
    },
    [books],
  );

  const enrichBook = useCallback(
    async (id: string, info: EnrichmentInfo) => {
      const current = books.find((b) => b.id === id);
      if (!current) return;
      const pages = typeof info.medianPages === "number" && info.medianPages > 0 ? info.medianPages : null;
      const merged: Book = {
        ...current,
        // Fill blanks only — never overwrite what the user already has.
        totalPages: current.totalPages > 0 ? current.totalPages : (pages ?? current.totalPages),
        currentPage:
          current.status === "read" && current.totalPages === 0 && pages
            ? pages
            : current.currentPage,
        coverUrl: current.coverUrl ?? info.coverUrl ?? current.coverUrl,
        publishYear: current.publishYear ?? info.firstPublishYear ?? null,
        details: {
          workKey: info.workKey ?? null,
          workUrl: info.workUrl ?? null,
          description: info.description ?? null,
          subjects: (info.subjects ?? []).slice(0, 10),
          ratingAverage: info.ratingAverage ?? null,
          ratingCount: info.ratingCount ?? null,
          fetchedAt: Date.now(),
        },
      };
      setBooks((prev) => prev.map((b) => (b.id === id ? merged : b)));
      if (dbAvailable.current) {
        try {
          await updateBookRow(merged);
        } catch {
          // Optimistic state stands.
        }
      }
    },
    [books],
  );

  const getBook = useCallback(
    (id: string) => books.find((b) => b.id === id),
    [books],
  );

  const addSession = useCallback(
    async (bookId: string, input: NewSessionInput): Promise<ReadingSession> => {
      const session: ReadingSession = {
        id: newId(),
        bookId,
        fromPage: input.fromPage,
        toPage: input.toPage,
        pages: Math.max(0, input.toPage - input.fromPage),
        minutes: Math.max(1, Math.round(input.minutes)),
        createdAt: Date.now(),
      };
      const current = books.find((b) => b.id === bookId);
      const merged =
        current == null
          ? null
          : (() => {
              const finished = current.totalPages > 0 && input.toPage >= current.totalPages;
              return {
                ...current,
                currentPage: input.toPage,
                status: finished ? "read" : current.status === "read" ? "read" : "reading",
                finishedMonth: finished
                  ? (current.finishedMonth ?? new Date().getMonth())
                  : current.finishedMonth,
              } as Book;
            })();
      setSessions((prev) => [session, ...prev]);
      if (merged) {
        setBooks((prev) => prev.map((b) => (b.id === bookId ? merged : b)));
      }
      if (dbAvailable.current) {
        try {
          await insertSession(session);
        } catch {
          // History is append-only; state stands.
        }
        if (merged) {
          try {
            await updateBookRow(merged);
          } catch {
            // State stands.
          }
        }
      }
      return session;
    },
    [books],
  );

  const getSessions = useCallback(
    (bookId: string) =>
      sessions
        .filter((s) => s.bookId === bookId)
        // NaN-proof: legacy sessions can carry undefined createdAt, which
        // otherwise compares as equal and keeps oldest-first storage order.
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [sessions],
  );

  const startSession = useCallback(async (bookId: string, startPage: number) => {
    const next = { bookId, startedAt: Date.now(), startPage };
    setActiveSession(next);
    if (dbAvailable.current) {
      try {
        await setActiveSessionRow(next);
      } catch {
        // In-memory session still works.
      }
    }
  }, []);

  const endActiveSession = useCallback(async () => {
    setActiveSession(null);
    if (dbAvailable.current) {
      try {
        await clearActiveSessionRow();
      } catch {
        // State stands.
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!dbAvailable.current) return;
    try {
      const [nextBooks, nextSessions, nextActive] = await Promise.all([
        listBooks(),
        listSessions(),
        getActiveSessionRow(),
      ]);
      setBooks(nextBooks);
      setSessions(nextSessions);
      setActiveSession(nextActive);
    } catch {
      // Keep the current in-memory state on read failure.
    }
  }, []);

  const value = useMemo(
    () => ({
      books,
      sessions,
      activeSession,
      ready,
      dbError,
      dataSource,
      addBook,
      bulkAddBooks,
      updateBook,
      deleteBook,
      enrichBook,
      getBook,
      addSession,
      getSessions,
      startSession,
      endActiveSession,
      refresh,
    }),
    [
      books,
      sessions,
      activeSession,
      ready,
      dbError,
      addBook,
      bulkAddBooks,
      updateBook,
      deleteBook,
      enrichBook,
      getBook,
      addSession,
      getSessions,
      startSession,
      endActiveSession,
      refresh,
      dataSource,
    ],
  );

  return <BooksContext.Provider value={value}>{children}</BooksContext.Provider>;
}

export function useBooks(): BooksContextValue {
  const ctx = useContext(BooksContext);
  if (!ctx) throw new Error("useBooks must be used within BooksProvider");
  return ctx;
}
