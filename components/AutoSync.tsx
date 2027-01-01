"use client";

import { useEffect } from "react";
import { scheduleAutoSync } from "@/lib/sync/auto";
import { useBooks } from "@/store/books";

/**
 * Background sync triggers: once on app open, on tab focus/visible, and on
 * network reconnect. Renders nothing. Finished data only — the live reading
 * timer stays local-only. Failures stay silent; the next trigger retries.
 */
export default function AutoSync() {
  const { refresh, ready, dbRole } = useBooks();

  useEffect(() => {
    if (!ready || dbRole !== "leader") return;
    let cancelled = false;
    const trigger = async () => {
      if (cancelled) return;
      if (await scheduleAutoSync()) {
        if (!cancelled) await refresh().catch(() => undefined);
      }
    };
    void trigger();
    const onFocus = () => void trigger();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void trigger();
    };
    const onOnline = () => void trigger();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [ready, dbRole, refresh]);

  return null;
}
