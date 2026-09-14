/**
 * Open Library cover lookup for library imports and the detail-page
 * "fetch cover" button.
 *
 * Two tiers: books with an ISBN resolve instantly to a covers-API URL
 * (zero network — a missing cover simply never renders and the
 * typographic cover stands in). Books without an ISBN get one
 * title/author search each; only verified cover hits are kept.
 * Everything here never throws — failures resolve to null.
 */

import type { ImportCandidate } from "./csv";

/** Direct covers-API URL for an ISBN (unverified; the UI falls back). */
export function isbnCoverUrl(isbn: string): string {
  return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
}

interface CoverSearchDoc {
  key?: string;
  title?: string;
  cover_i?: number;
}

/** Title/author cover search. Exported for the detail-page fetch button. Never throws. */
export async function searchCoverByTitleAuthor(title: string, author: string): Promise<string | null> {
  const params = new URLSearchParams({
    title,
    limit: "4",
    fields: "key,title,cover_i",
  });
  // "Unknown" is our placeholder, not a real query term.
  if (author.trim().toLowerCase() !== "unknown") params.set("author", author);
  try {
    const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { docs?: CoverSearchDoc[] };
    const docs = (json.docs ?? []).filter(
      (d) => d.key?.startsWith("/works/") && typeof d.cover_i === "number" && d.cover_i > 0,
    );
    if (docs.length === 0) return null;
    // Prefer an exact title match; otherwise take the top covered hit.
    const needle = title.trim().toLowerCase();
    const pick = docs.find((d) => d.title?.trim().toLowerCase() === needle) ?? docs[0];
    return `https://covers.openlibrary.org/b/id/${pick.cover_i}-M.jpg`;
  } catch {
    return null;
  }
}

/**
 * Resolve one cover URL per candidate (null when none found). ISBN hits
 * are synchronous URL construction; the rest run through title/author
 * search in a small worker pool so a large import stays polite to the
 * API. Progress counts searched books only.
 */
export async function resolveImportCovers(
  candidates: ImportCandidate[],
  opts?: { concurrency?: number; onProgress?: (done: number, total: number) => void },
): Promise<(string | null)[]> {
  const out: (string | null)[] = new Array<string | null>(candidates.length).fill(null);
  const pendingIdx: number[] = [];
  candidates.forEach((c, i) => {
    if (c.isbn) out[i] = isbnCoverUrl(c.isbn);
    else pendingIdx.push(i);
  });
  const total = pendingIdx.length;
  if (total === 0) return out;
  let done = 0;
  opts?.onProgress?.(0, total);
  const workers = Math.max(1, Math.min(opts?.concurrency ?? 5, total));
  let cursor = 0;
  const run = async (): Promise<void> => {
    while (cursor < pendingIdx.length) {
      const listIdx = cursor;
      cursor += 1;
      const candIdx = pendingIdx[listIdx];
      const c = candidates[candIdx];
      out[candIdx] = await searchCoverByTitleAuthor(c.title, c.author);
      done += 1;
      opts?.onProgress?.(done, total);
    }
  };
  await Promise.all(Array.from({ length: workers }, run));
  return out;
}
