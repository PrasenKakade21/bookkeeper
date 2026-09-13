"use client";

import { useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import BackButton from "@/components/BackButton";
import { dbClose } from "@/lib/db/client";

/**
 * TEMPORARY dev-only test helper: wipes the on-device library (OPFS SQLite
 * files + all bookkeeper:* localStorage keys, including the onboarding flag)
 * so the next load is a true first run. Renders nothing in production.
 * DELETE THIS FILE before shipping.
 */
export default function DeletePage() {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);

  if (process.env.NODE_ENV !== "development") {
    return (
      <div className="flex min-h-dvh justify-center bg-cream-100">
        <div className="w-full max-w-[430px] bg-cream-50 px-5 pb-10 pt-6 sm:border-x sm:border-line">
          <p className="py-10 text-center text-[13px] text-ink-400">
            Not available in production.
          </p>
        </div>
      </div>
    );
  }

  const push = (line: string) => setLog((prev) => [...prev, line]);

  const wipe = async () => {
    if (busy) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    setLog([]);
    try {
      // 1. Shut the worker down first — otherwise the OPFS lock blocks deletion.
      try {
        await dbClose();
        push("Database worker closed, lock released.");
      } catch (e) {
        push(`Worker close skipped: ${e instanceof Error ? e.message : e}`);
      }
      // 2. All bookkeeper localStorage keys (ledger backups, sync marks, onboarding flag).
      const doomed: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith("bookkeeper:")) doomed.push(key);
      }
      doomed.forEach((key) => window.localStorage.removeItem(key));
      push(`Cleared ${doomed.length} localStorage key${doomed.length === 1 ? "" : "s"}.`);
      // 3. Everything in the origin private file system (the SQLite database).
      const root = await navigator.storage.getDirectory();
      // keys() exists in Chrome but this repo's TS DOM lib predates it.
      const names = root as unknown as { keys(): AsyncIterable<string> };
      let removed = 0;
      for await (const name of names.keys()) {
        await root.removeEntry(name, { recursive: true });
        removed++;
      }
      push(`Deleted ${removed} OPFS entr${removed === 1 ? "y" : "ies"}.`);
      push("Done — reloading into a fresh install…");
      window.setTimeout(() => {
        window.location.href = "/";
      }, 1200);
    } catch (e) {
      push(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
      setArmed(false);
    }
  };

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="w-full max-w-[430px] bg-cream-50 px-5 pb-10 pt-6 sm:border-x sm:border-line">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/" />
          <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
            Danger zone
          </h1>
          <span className="w-10" aria-hidden />
        </div>

        <div className="mt-6 rounded-3xl border border-[#d8b4b4] bg-[#faf0ee] p-5">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-[#8a3d3d]">
            <TriangleAlert className="h-5 w-5" strokeWidth={1.9} />
            Dev-only wipe (temporary)
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-600">
            Deletes the on-device SQLite database, all{" "}
            <code className="rounded bg-[#f0ddd9] px-1">bookkeeper:*</code>{" "}
            keys and the onboarding flag. The next load behaves like a
            brand-new install. Cloud data is untouched.
          </p>
          <button
            onClick={() => void wipe()}
            disabled={busy}
            className={`mt-4 flex h-12 w-full items-center justify-center rounded-2xl text-[15px] font-medium transition-colors disabled:opacity-40 ${
              armed
                ? "bg-[#8a3d3d] text-cream-50 hover:bg-[#753333]"
                : "border border-[#8a3d3d] text-[#8a3d3d] hover:bg-[#f3e2de]"
            }`}
          >
            {busy ? "Wiping…" : armed ? "Tap again to confirm wipe" : "Delete all local data"}
          </button>
        </div>

        {log.length > 0 ? (
          <ul className="mt-4 flex flex-col gap-1.5 rounded-3xl border border-line bg-card p-4">
            {log.map((line, i) => (
              <li key={i} className="font-mono text-[12px] leading-relaxed text-ink-600">
                {line}
              </li>
            ))}
          </ul>
        ) : null}

        <p className="mt-5 text-center text-[12.5px] text-ink-400">
          <Link href="/" className="font-medium text-forest-600 hover:text-forest-700">
            Back to the app
          </Link>{" "}
          without deleting anything.
        </p>
      </div>
    </div>
  );
}
