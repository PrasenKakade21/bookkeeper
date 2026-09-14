/**
 * Goodreads CSV export mapping ("My Books → Import and export").
 *
 * Verified columns: Book Id, Title, Author, Author l-f, Additional Authors,
 * ISBN, ISBN13, My Rating, Average Rating, Publisher, Binding,
 * Number of Pages, Year Published, Original Publication Year, Date Read,
 * Date Added, Bookshelves, Bookshelves with positions, Exclusive Shelf,
 * My Review, Spoiler, Private Notes, Read Count, Owned Copies.
 *
 * Deliberately NOT carried over: star ratings + reviews (no home in the
 * schema — disclosed in the UI), Read Count / date ranges (never synthesized
 * into fake sessions), shelves (no tags concept), Binding (imports land as
 * physical entries; an ebook file can be attached later).
 */

import type { BookStatus } from "@/data/books";
import {
  csvHelpers,
  monthFromExportDate,
  parseExportDate,
  type ImportCandidate,
  type ImportSkipped,
} from "./csv";

type Row = Record<string, string>;

function shelfToStatus(shelf: string): BookStatus {
  const s = shelf.trim().toLowerCase();
  if (s === "read") return "read";
  if (s === "currently-reading") return "reading";
  // "to-read", custom exclusive shelves, and anything unexpected all land
  // here rather than dropping the book.
  return "want-to-read";
}

export function parseGoodreadsRows(rows: Row[]): {
  candidates: ImportCandidate[];
  skipped: ImportSkipped[];
} {
  const { cell, toInt } = csvHelpers;
  const candidates: ImportCandidate[] = [];
  const skipped: ImportSkipped[] = [];
  for (const row of rows) {
    const title = cell(row, "Title");
    const author = cell(row, "Author") || cell(row, "Author l-f");
    if (!title) {
      skipped.push({ title: "(untitled row)", author, reason: "No title in this row." });
      continue;
    }
    const status = shelfToStatus(cell(row, "Exclusive Shelf"));
    const ownedCopies = toInt(cell(row, "Owned Copies"));
    const yearPublished = toInt(cell(row, "Year Published"));
    const originalYear = toInt(cell(row, "Original Publication Year"));
    const isbn13 = cell(row, "ISBN13").replace(/[^0-9Xx]/g, "");
    const isbn = cell(row, "ISBN").replace(/[^0-9Xx]/g, "");
    candidates.push({
      title,
      author: author || "Unknown",
      status,
      ownership: ownedCopies >= 1 ? "owned" : undefined,
      totalPages: toInt(cell(row, "Number of Pages")),
      publishYear: yearPublished > 0 ? yearPublished : originalYear > 0 ? originalYear : null,
      finishedMonth:
        status === "read" ? monthFromExportDate(cell(row, "Date Read")) : undefined,
      addedAtMs: parseExportDate(cell(row, "Date Added")),
      isbn: isbn13 || isbn || undefined,
    });
  }
  return { candidates, skipped };
}
