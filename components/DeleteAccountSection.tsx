"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import { deleteUser, useSession } from "@/lib/auth-client";
import { clearMarks } from "@/lib/sync/engine";
import { clearSyncStatus } from "@/lib/sync/auto";

function friendlyError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes("password")) {
    return "That password doesn't match — try again, or leave it blank if you signed in with Google.";
  }
  if (msg.includes("expir") || msg.includes("fresh") || msg.includes("stale")) {
    return "Your sign-in has gone stale. Sign out, sign back in, then delete your account.";
  }
  return raw || "Could not delete your account. Please try again.";
}

/**
 * Self-serve account deletion for Settings. A warning popup confirms the
 * action; confirming erases the cloud account plus every synced book and
 * session. The on-device library stays put — it lives with the user.
 */
export default function DeleteAccountSection() {
  const router = useRouter();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return null;

  const close = () => {
    if (busy) return;
    setOpen(false);
    setPassword("");
    setError(null);
  };

  const runDelete = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await deleteUser({
        password: password ? password : undefined,
      });
      if (res.error) throw new Error(res.error.message ?? "Account deletion failed.");
      // The next account on this device must sync from scratch.
      clearMarks();
      clearSyncStatus();
      router.push("/home");
    } catch (e) {
      setError(friendlyError(e instanceof Error ? e.message : ""));
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="danger-zone"
      className="mt-4 rounded-3xl border border-[#d8b4b4] bg-[#faf0ee] px-4 py-4 dark:border-[#5c3f3f] dark:bg-[#292524]"
      style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
    >
      <h2 id="danger-zone" className="font-serif-display text-[16px] font-semibold text-[#8a3d3d] dark:text-[#e0a8a8]">
        Danger zone
      </h2>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
        Permanently delete your cloud account and everything synced to it.
      </p>
      <button
        onClick={() => setOpen(true)}
        className="mt-3 flex h-11 w-full items-center justify-center rounded-2xl border border-[#8a3d3d] text-[14px] font-medium text-[#8a3d3d] transition-colors hover:bg-[#f3e2de] dark:border-[#e0a8a8] dark:text-[#e0a8a8] dark:hover:bg-[#3a3232]"
      >
        Delete my account
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={close}
        >
          <div
            className="w-full max-w-[380px] rounded-3xl border border-line bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="flex items-center gap-2 text-[16px] font-semibold text-ink-900">
              <TriangleAlert className="h-5 w-5 shrink-0 text-[#8a3d3d] dark:text-[#e0a8a8]" strokeWidth={1.9} />
              <span id="delete-account-title">Delete your account?</span>
            </p>
            <div className="mt-2 space-y-2 text-[13.5px] leading-relaxed text-ink-600">
              <p>
                This permanently erases your cloud account and every book and reading
                session synced to it. There is no undo.
              </p>
              <p>
                Your books stay on this device — only the cloud copy and the account
                itself are deleted.
              </p>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                Password{" "}
                <span className="font-normal text-ink-400">
                  (email accounts only — leave blank for Google sign-in)
                </span>
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Only if asked"
                autoComplete="current-password"
                className="w-full rounded-2xl border border-line bg-cream-50 px-4 py-3 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-forest-500"
              />
            </label>

            {error ? (
              <p className="mt-3 text-[13px] leading-relaxed text-[#8a3d3d] dark:text-[#e0a8a8]" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-4 flex gap-2.5">
              <button
                onClick={close}
                disabled={busy}
                className="flex h-12 flex-1 items-center justify-center rounded-2xl border border-line text-[14.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100 disabled:opacity-40"
              >
                Keep my account
              </button>
              <button
                onClick={() => void runDelete()}
                disabled={busy}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#8a3d3d] text-[14.5px] font-medium text-cream-50 transition-colors hover:bg-[#753333] disabled:opacity-40"
              >
                {busy ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : null}
                {busy ? "Deleting…" : "Yes, delete it"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
