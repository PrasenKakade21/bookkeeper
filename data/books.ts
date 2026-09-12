export type BookStatus =
  | "want-to-read"
  | "want-to-buy"
  | "already-bought"
  | "reading"
  | "read";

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
  "want-to-buy": "Want to Buy",
  "already-bought": "Already Bought",
};

export const books: Book[] = [
  {
    id: "daily-stoic",
    title: "The Daily Stoic",
    author: "Ryan Holiday",
    status: "reading",
    genre: "Philosophy",
    totalPages: 320,
    currentPage: 204,
    addedAt: "Jan 28",
    addedOrder: 4,
    cover: {
      bg: "#f6efdd",
      band: "#435c46",
      ink: "#2b2a26",
      sub: "#6b675e",
      motif: "columns",
      smallCapsTop: "Ryan Holiday",
    },
  },
  {
    id: "klara",
    title: "Klara and the Sun",
    author: "Kazuo Ishiguro",
    status: "reading",
    genre: "Fiction",
    totalPages: 303,
    currentPage: 87,
    addedAt: "Feb 2",
    addedOrder: 5,
    cover: {
      bg: "#fdf0d5",
      band: "#d68c45",
      ink: "#3a3226",
      sub: "#8a7a5c",
      motif: "sun",
      smallCapsTop: "Kazuo Ishiguro",
    },
  },
  {
    id: "atomic-habits",
    title: "Atomic Habits",
    author: "James Clear",
    status: "read",
    genre: "Self Help",
    finishedMonth: 1,
    totalPages: 320,
    currentPage: 320,
    addedAt: "Feb 14",
    addedOrder: 9,
    cover: {
      bg: "#f3ece0",
      band: "#8a6d3b",
      ink: "#2e2a22",
      sub: "#8a7a5c",
      motif: "grid",
      smallCapsTop: "Tiny Changes",
    },
  },
  {
    id: "dune",
    title: "Dune",
    author: "Frank Herbert",
    status: "want-to-read",
    genre: "Sci-Fi",
    totalPages: 688,
    currentPage: 0,
    addedAt: "Feb 11",
    addedOrder: 8,
    cover: {
      bg: "#1f1b16",
      band: "#d68c45",
      ink: "#f6efdd",
      sub: "#b9a888",
      motif: "orbit",
      smallCapsTop: "Frank Herbert",
    },
  },
  {
    id: "midnight-library",
    title: "The Midnight Library",
    author: "Matt Haig",
    status: "already-bought",
    genre: "Fiction",
    totalPages: 304,
    currentPage: 0,
    addedAt: "Feb 8",
    addedOrder: 7,
    cover: {
      bg: "#1e3a4c",
      band: "#7fb3b0",
      ink: "#f2f6f4",
      sub: "#9fc2bf",
      motif: "arch",
      smallCapsTop: "Matt Haig",
    },
  },
  {
    id: "piranesi",
    title: "Piranesi",
    author: "Susanna Clarke",
    status: "want-to-read",
    genre: "Fantasy",
    totalPages: 272,
    currentPage: 0,
    addedAt: "Feb 5",
    addedOrder: 6,
    cover: {
      bg: "#e9e6da",
      band: "#4f6b56",
      ink: "#2b2a26",
      sub: "#6b675e",
      motif: "waves",
      smallCapsTop: "Susanna Clarke",
    },
  },
  {
    id: "project-hail-mary",
    title: "Project Hail Mary",
    author: "Andy Weir",
    status: "want-to-buy",
    genre: "Sci-Fi",
    totalPages: 476,
    currentPage: 0,
    addedAt: "Jan 30",
    addedOrder: 3,
    cover: {
      bg: "#14151f",
      band: "#e07a5f",
      ink: "#f4f1e8",
      sub: "#a09a8c",
      motif: "orbit",
      smallCapsTop: "Andy Weir",
    },
  },
  {
    id: "sapiens",
    title: "Sapiens",
    author: "Yuval Noah Harari",
    status: "read",
    genre: "History",
    finishedMonth: 3,
    totalPages: 443,
    currentPage: 443,
    addedAt: "Jan 18",
    addedOrder: 2,
    cover: {
      bg: "#f0e7d3",
      band: "#9c6644",
      ink: "#33291f",
      sub: "#8a7a5c",
      motif: "columns",
      smallCapsTop: "Yuval Noah Harari",
    },
  },
  {
    id: "pilgrim-continues",
    title: "The Pilgrim Continues His Way",
    author: "Unknown",
    status: "want-to-buy",
    genre: "Spirituality",
    totalPages: 228,
    currentPage: 0,
    addedAt: "Jan 12",
    addedOrder: 1,
    cover: {
      bg: "#e5ddd0",
      band: "#6b675e",
      ink: "#2b2a26",
      sub: "#6b675e",
      motif: "waves",
      smallCapsTop: "A Classic",
    },
  },
  {
    id: "the-alchemist",
    title: "The Alchemist",
    author: "Paulo Coelho",
    status: "read",
    genre: "Fiction",
    finishedMonth: 0,
    totalPages: 208,
    currentPage: 208,
    addedAt: "Dec 3",
    addedOrder: 0,
    cover: {
      bg: "#f2e3c9",
      band: "#b08968",
      ink: "#3a2f22",
      sub: "#8a7a5c",
      motif: "sun",
      smallCapsTop: "Paulo Coelho",
    },
  },
  {
    id: "deep-work",
    title: "Deep Work",
    author: "Cal Newport",
    status: "read",
    genre: "Self Help",
    finishedMonth: 2,
    totalPages: 304,
    currentPage: 304,
    addedAt: "Nov 21",
    addedOrder: -1,
    cover: {
      bg: "#dfe7ec",
      band: "#4a6b7c",
      ink: "#22303a",
      sub: "#6b7f8c",
      motif: "columns",
      smallCapsTop: "Cal Newport",
    },
  },
  {
    id: "educated",
    title: "Educated",
    author: "Tara Westover",
    status: "read",
    genre: "Memoir",
    finishedMonth: 4,
    totalPages: 334,
    currentPage: 334,
    addedAt: "Nov 8",
    addedOrder: -2,
    cover: {
      bg: "#f3e2d8",
      band: "#9a5b5b",
      ink: "#3a2626",
      sub: "#8c6f6a",
      motif: "arch",
      smallCapsTop: "Tara Westover",
    },
  },
  {
    id: "the-hobbit",
    title: "The Hobbit",
    author: "J.R.R. Tolkien",
    status: "read",
    genre: "Fantasy",
    finishedMonth: 5,
    totalPages: 310,
    currentPage: 310,
    addedAt: "Oct 17",
    addedOrder: -3,
    cover: {
      bg: "#dde5d3",
      band: "#4f6b56",
      ink: "#263026",
      sub: "#6b7565",
      motif: "orbit",
      smallCapsTop: "J.R.R. Tolkien",
    },
  },
];

export function getStatusCounts(list: Book[]): Record<BookStatus, number> {
  return {
    read: list.filter((b) => b.status === "read").length,
    reading: list.filter((b) => b.status === "reading").length,
    "want-to-read": list.filter((b) => b.status === "want-to-read").length,
    "want-to-buy": list.filter((b) => b.status === "want-to-buy").length,
    "already-bought": list.filter((b) => b.status === "already-bought").length,
  };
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

export function getPagesRead(list: Book[]): number {
  return list.filter((b) => b.status === "read").reduce((sum, b) => sum + b.totalPages, 0);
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
