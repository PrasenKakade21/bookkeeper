/**
 * StoryGraph CSV export mapping (Profile → Export).
 *
 * Verified columns: Title | Authors | Contributors | ISBN/UID | Format |
 * Read Status | Date Added | Last Date Read | Dates Read | Read Count |
 * Moods | Pace | Character- or Plot-Driven? | Strong Character Development? |
 * Loveable Characters? | Diverse Characters? | Flawed Characters? |
 * Star Rating | Review | Content Warnings | Content Warning Description |
 * Tags | Owned?
 *
 * Read Status values: read, currently reading, to-read, did-not-finish.
 * DNF has no matching status in the app, so it lands as Want to Read
 * (disclosed in the UI). No page counts in the export — those fill in via
 * on-demand Open Library enrichment when a book is opened. Ratings, reviews,
 * moods, and tags have no home in the schema and are not carried over.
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

function statusToStatus(s: string): BookStatus {
  const v = s.trim().toLowerCase();
  if (v === "read") return "read";
  if (v === "currently reading") return "reading";
  // "to-read", "did-not-finish", and anything unexpected land here rather
  // than dropping the book.
  return "want-to-read";
}

function cleanIsbn(v: string): string | undefined {
  const digits = v.replace(/[^0-9Xx]/g, "");
  return digits.length === 10 || digits.length === 13 ? digits : undefined;
}

export function parseStoryGraphRows(rows: Row[]): {
  candidates: ImportCandidate[];
  skipped: ImportSkipped[];
} {
  const { cell } = csvHelpers;
  const candidates: ImportCandidate[] = [];
  const skipped: ImportSkipped[] = [];
  for (const row of rows) {
    const title = cell(row, "Title");
    const author = cell(row, "Authors");
    if (!title) {
      skipped.push({ title: "(untitled row)", author, reason: "No title in this row." });
      continue;
    }
    const status = statusToStatus(cell(row, "Read Status"));
    const owned = cell(row, "Owned?").toLowerCase();
    candidates.push({
      title,
      author: author || "Unknown",
      status,
      ownership: owned === "yes" ? "owned" : undefined,
      totalPages: 0,
      publishYear: null,
      finishedMonth:
        status === "read" ? monthFromExportDate(cell(row, "Last Date Read")) : undefined,
      addedAtMs: parseExportDate(cell(row, "Date Added")),
      isbn: cleanIsbn(cell(row, "ISBN/UID")),
    });
  }
  return { candidates, skipped };
}
