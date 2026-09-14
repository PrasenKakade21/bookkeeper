/**
 * Internal file registry for imported ebook bytes (localStorage metadata;
 * bytes live in OPFS). The old /read shelf is gone — the registry now only
 * serves the in-shelf reader (kind, cover flag, page count, position).
 * Browser-only. Key is namespaced so it never collides with library/sync keys.
 */

import type { LocalBookMeta } from "./types";

const STORE_KEY = "bookkeeper:local-books:v1";

function readAll(): LocalBookMeta[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is LocalBookMeta =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as LocalBookMeta).id === "string" &&
        ((entry as LocalBookMeta).kind === "epub" ||
          (entry as LocalBookMeta).kind === "pdf" ||
          (entry as LocalBookMeta).kind === "mobi" ||
          (entry as LocalBookMeta).kind === "fb2" ||
          (entry as LocalBookMeta).kind === "txt"),
    );
  } catch {
    return [];
  }
}

function writeAll(books: LocalBookMeta[]): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(books));
}

export function getLocalBook(id: string): LocalBookMeta | null {
  return readAll().find((book) => book.id === id) ?? null;
}

export function saveLocalBook(meta: LocalBookMeta): void {
  const books = readAll().filter((book) => book.id !== meta.id);
  books.push(meta);
  writeAll(books);
}

export function updateLocalBook(id: string, patch: Partial<LocalBookMeta>): void {
  writeAll(readAll().map((book) => (book.id === id ? { ...book, ...patch } : book)));
}

export function removeLocalBook(id: string): void {
  writeAll(readAll().filter((book) => book.id !== id));
}

/** Record a reading position (EPUB CFI, or PDF page as a string). */
export function saveLocalBookPosition(id: string, position: string): void {
  updateLocalBook(id, { position, lastOpened: Date.now() });
}
