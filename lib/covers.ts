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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Could not read cover."));
    reader.readAsDataURL(blob);
  });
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
    try {
      const res = await fetch(`/api/cover?url=${encodeURIComponent(coverUrl)}`);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/") || blob.size === 0 || blob.size > MAX_BYTES) {
        return null;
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
