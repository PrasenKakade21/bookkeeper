import type { Book } from "@/data/books";

export interface OpenLibraryInfo {
  /** e.g. "/works/OL123W" */
  workKey: string;
  workUrl: string;
  coverUrl: string | null;
  description: string | null;
  subjects: string[];
  firstPublishYear: number | null;
  medianPages: number | null;
  ratingAverage: number | null;
  ratingCount: number | null;
}

interface SearchDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  number_of_pages_median?: number;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const timeout = AbortSignal.timeout(8000);
    const res = await fetch(url, {
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// In-session cache for OL JSON reads: retyped queries and repeat lookups
// resolve without network. Session lifetime only — OL data changes slowly
// and a reload starts fresh. Only successful responses are cached, never
// offline/timeout failures (those return null and stay uncached).
const searchCache = new Map<string, OpenLibrarySearchHit[]>();
const isbnCache = new Map<string, IsbnLookupResult | null>();
const MAX_CACHE_ENTRIES = 50;

function cacheSet<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (map.size >= MAX_CACHE_ENTRIES && !map.has(key)) {
    const oldest = map.keys().next();
    if (!oldest.done) map.delete(oldest.value);
  }
  map.set(key, value);
}

export interface OpenLibrarySearchHit {
  key: string;
  title: string;
  author: string;
  coverUrl: string | null;
  firstPublishYear: number | null;
  pages: number | null;
}

// Enrichment younger than this is treated as fresh — a second tap inside
// the window skips its OL fetches entirely.
const DETAILS_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * True when cached OL details were fetched within the freshness window.
 * Plain helper (not a hook) so components can call it from render and
 * event handlers without tripping the purity lint rule.
 */
export function isDetailsFresh(
  details: { fetchedAt?: number } | null | undefined,
): boolean {
  return (details?.fetchedAt ?? 0) > Date.now() - DETAILS_TTL_MS;
}

/**
 * Free-text search for the Add Book screen. Never throws — returns an
 * empty list when offline or when nothing matches.
 *
 * Results are cached per session (keyed by normalized query) and the
 * request can be cancelled via `opts.signal` for debounced typing.
 */
export async function searchLibraryBooks(
  query: string,
  opts?: { signal?: AbortSignal },
): Promise<OpenLibrarySearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const cacheKey = q.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;
  const params = new URLSearchParams({
    q,
    limit: "6",
    fields: "key,title,author_name,cover_i,first_publish_year,number_of_pages_median",
  });
  const search = await fetchJson<{ docs?: SearchDoc[] }>(
    `https://openlibrary.org/search.json?${params.toString()}`,
    opts?.signal,
  );
  // Null means the fetch itself failed (offline/timeout/abort) — don't
  // cache that as "no matches".
  if (!search) return [];
  const hits = (search.docs ?? [])
    .filter((d) => d.key?.startsWith("/works/") && d.title)
    .map((d) => ({
      key: d.key as string,
      title: d.title as string,
      author: d.author_name?.[0] ?? "Unknown",
      coverUrl:
        typeof d.cover_i === "number" && d.cover_i > 0
          ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`
          : null,
      firstPublishYear: d.first_publish_year ?? null,
      pages: d.number_of_pages_median ?? null,
    }));
  cacheSet(searchCache, cacheKey, hits);
  return hits;
}

export interface IsbnLookupResult {
  title: string;
  author: string;
  pages: number | null;
  coverUrl: string | null;
  publishYear: number | null;
}

/**
 * Look up an edition by ISBN for the barcode scanner flow. Never throws —
 * returns null when offline or when the ISBN isn't on Open Library.
 */
export async function lookupByIsbn(raw: string): Promise<IsbnLookupResult | null> {
  const isbn = raw.replace(/[^0-9Xx]/g, "");
  if (isbn.length !== 10 && isbn.length !== 13) return null;
  const cached = isbnCache.get(isbn);
  if (cached !== undefined) return cached;
  const edition = await fetchJson<{
    title?: string;
    authors?: { key?: string }[];
    covers?: number[];
    number_of_pages?: number;
    publish_date?: string;
  }>(`https://openlibrary.org/isbn/${isbn}.json`);
  if (!edition?.title) return null;

  let author = "Unknown";
  const authorKey = edition.authors?.[0]?.key;
  if (authorKey) {
    const authorDoc = await fetchJson<{ name?: string }>(
      `https://openlibrary.org${authorKey}.json`,
    );
    if (authorDoc?.name) author = authorDoc.name;
  }

  const coverId = edition.covers?.[0];
  const yearMatch = edition.publish_date?.match(/(\d{4})/);

  const result: IsbnLookupResult = {
    title: edition.title,
    author,
    pages: typeof edition.number_of_pages === "number" ? edition.number_of_pages : null,
    coverUrl:
      typeof coverId === "number" && coverId > 0
        ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
        : null,
    publishYear: yearMatch ? parseInt(yearMatch[1], 10) : null,
  };
  cacheSet(isbnCache, isbn, result);
  return result;
}

/**
 * Look up a book on Open Library (free, no auth) and return enrichment info.
 * Never throws — returns null when offline or when no match is found,
 * so pages can always fall back to local sample data.
 */
export async function getOpenLibraryInfo(book: Book): Promise<OpenLibraryInfo | null> {
  const params = new URLSearchParams({
    title: book.title,
    limit: "3",
    fields: "key,title,author_name,cover_i,first_publish_year,number_of_pages_median",
  });
  // "Unknown" is a placeholder author in our sample data, not a real query term.
  if (book.author.toLowerCase() !== "unknown") {
    params.set("author", book.author);
  }

  const search = await fetchJson<{ docs?: SearchDoc[] }>(
    `https://openlibrary.org/search.json?${params.toString()}`,
  );
  const docs = search?.docs ?? [];
  if (docs.length === 0) return null;

  // Prefer a doc whose title closely matches; otherwise take the top hit.
  const needle = book.title.toLowerCase();
  const doc =
    docs.find((d) => d.key?.startsWith("/works/") && d.title?.toLowerCase() === needle) ??
    docs.find((d) => d.key?.startsWith("/works/"));
  if (!doc?.key) return null;

  const workKey = doc.key;
  const [work, ratings] = await Promise.all([
    fetchJson<{
      description?: string | { value?: string };
      subjects?: string[];
      covers?: number[];
    }>(`https://openlibrary.org${workKey}.json`),
    fetchJson<{ summary?: { average?: number; count?: number } }>(
      `https://openlibrary.org${workKey}/ratings.json`,
    ),
  ]);

  let description: string | null = null;
  if (typeof work?.description === "string") {
    description = work.description;
  } else if (typeof work?.description?.value === "string") {
    description = work.description.value;
  }

  const coverId = doc.cover_i ?? work?.covers?.[0];
  // coverId can be -1 when no cover exists.
  const coverUrl =
    typeof coverId === "number" && coverId > 0
      ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
      : null;

  return {
    workKey,
    workUrl: `https://openlibrary.org${workKey}`,
    coverUrl,
    description,
    subjects: Array.isArray(work?.subjects) ? work.subjects.slice(0, 6) : [],
    firstPublishYear: doc.first_publish_year ?? null,
    medianPages: doc.number_of_pages_median ?? null,
    ratingAverage:
      typeof ratings?.summary?.average === "number" ? ratings.summary.average : null,
    ratingCount:
      typeof ratings?.summary?.count === "number" ? ratings.summary.count : null,
  };
}
