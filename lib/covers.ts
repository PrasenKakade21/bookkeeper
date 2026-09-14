/**
 * On-device cover cache. Each cover is downloaded ONCE (through the
 * same-origin /api/cover proxy) and stored as a data URL in the local
 * `covers` table; every render after that reads from the database, so the
 * covers API sees no repeat traffic. Keyed by remote URL — bytes are
 * refetchable any time, so the table is never synced and never backed up.
 *
 * Browser-only: the repository posts to the OPFS worker. All failures
 * resolve to null and callers fall back to the typographic cover.
 */

import { useEffect, useState } from "react";
import { getCoverData, putCoverData } from "@/lib/db/repository";

const MAX_BYTES = 3_000_000;

// Session caches so repeat renders (and re-renders) never touch the DB.
const memory = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();
// URLs that failed this session — a dead cover stays dead until reload
// instead of refetching on every mount (imported ISBN URLs that 404
// would otherwise cost a request per book per library visit).
const failed = new Set<string>();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Could not read cover."));
    reader.readAsDataURL(blob);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Same-origin proxy URL for a remote cover. Previews (add/edit/detail)
 * render through this instead of hitting covers.openlibrary.org directly,
 * so every image view shares the proxy's immutable cache instead of
 * bypassing the cover pipeline's accounting.
 */
export function coverProxyUrl(coverUrl: string): string {
  return `/api/cover?url=${encodeURIComponent(coverUrl)}`;
}

/**
 * One proxied download attempt. Returns the data URL on success, the string
 * "missing" for a permanent 404 (no cover exists — retrying is pointless),
 * or null for a transient failure (timeout, 502, network) worth retrying.
 */
async function tryDownload(coverUrl: string): Promise<string | "missing" | null> {
  try {
    const res = await fetch(coverProxyUrl(coverUrl), {
      // Ceiling above the proxy's own 30s upstream timeout.
      signal: AbortSignal.timeout(45000),
    });
    if (res.status === 404) return "missing";
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/") || blob.size === 0 || blob.size > MAX_BYTES) {
      return "missing";
    }
    const dataUrl = await blobToDataUrl(blob);
    memory.set(coverUrl, dataUrl);
    try {
      await putCoverData(coverUrl, dataUrl);
    } catch {
      // Session-only cover — renders fine until reload.
    }
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Return a renderable data URL for a remote cover, downloading + caching on
 * miss. Concurrent callers share one in-flight request. Never throws.
 */
export async function ensureLocalCover(
  coverUrl: string | null | undefined,
): Promise<string | null> {
  if (!coverUrl || !/^https?:\/\//.test(coverUrl)) return null;
  const cached = memory.get(coverUrl);
  if (cached) return cached;
  if (failed.has(coverUrl)) return null;
  const flight = pending.get(coverUrl);
  if (flight) return flight;

  const job = (async (): Promise<string | null> => {
    try {
      const stored = await getCoverData(coverUrl);
      if (stored) {
        memory.set(coverUrl, stored);
        return stored;
      }
    } catch {
      // DB unavailable (SSR, locked) — still try the network below so the
      // cover shows this session; it just won't persist.
    }
    const first = await tryDownload(coverUrl);
    if (first && first !== "missing") return first;
    if (first === null) {
      // Transient failure (slow network, upstream hiccup): one retry after a
      // breather. The typographic cover stays up meanwhile, and a success
      // here still lands in the on-device cache like any other download.
      await sleep(3000);
      const second = await tryDownload(coverUrl);
      if (second && second !== "missing") return second;
    }
    // Permanent from here on: genuinely missing covers and twice-failed
    // downloads stay failed until reload instead of costing a request
    // per book per library visit.
    failed.add(coverUrl);
    return null;
  })();

  pending.set(coverUrl, job);
  try {
    return await job;
  } finally {
    pending.delete(coverUrl);
  }
}

/** Render hook: data URL when the cover is cached/downloadable, else null. */
export function useLocalCover(coverUrl: string | null | undefined): string | null {
  // Derived during render (not in the effect) so a URL change resets
  // immediately even when the same hook instance is reused across books.
  const [state, setState] = useState<{ url: string | null | undefined; src: string | null }>(
    () => ({ url: coverUrl, src: coverUrl ? (memory.get(coverUrl) ?? null) : null }),
  );
  if (state.url !== coverUrl) {
    setState({ url: coverUrl, src: coverUrl ? (memory.get(coverUrl) ?? null) : null });
  }
  useEffect(() => {
    if (!coverUrl) return;
    let cancelled = false;
    void ensureLocalCover(coverUrl).then((s) => {
      if (!cancelled && s) setState({ url: coverUrl, src: s });
    });
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);
  return state.url === coverUrl ? state.src : null;
}
