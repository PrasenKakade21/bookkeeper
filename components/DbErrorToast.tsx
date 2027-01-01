"use client";

import { useState } from "react";
import { useBooks } from "@/store/books";

/**
 * On-device failure surface (Phases 1+2): write failures from the store's
 * optimistic UI, plus the `dbError` memory-mode state (previously set but
 * never displayed — the second tab silently lost edits).
 */
export default function DbErrorToast() {
  const { writeError, clearWriteError, dbError } = useBooks();
  // Dismiss hides this exact message until a new one arrives.
  const [hiddenError, setHiddenError] = useState<string | null>(null);
  const shownDbError = dbError && hiddenError !== dbError ? dbError : null;
  if (!writeError && !shownDbError) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed inset-x-0 bottom-20 z-50 mx-auto flex w-[calc(100%-2.5rem)] max-w-md flex-col gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:mx-0 md:w-full"
    >
      {writeError ? (
        <div className="rounded-2xl border border-[#d8b4b4] bg-[#faf0ee] p-4 shadow-lg">
          <p className="text-[13px] font-semibold text-[#8a3d3d]">Couldn&apos;t save on this device</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-600">{writeError}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex h-10 flex-1 items-center justify-center rounded-xl bg-[#8a3d3d] text-[13.5px] font-medium text-cream-50 hover:bg-[#753333]"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={clearWriteError}
              className="flex h-10 flex-1 items-center justify-center rounded-xl border border-[#8a3d3d] text-[13.5px] font-medium text-[#8a3d3d] hover:bg-[#f3e2de]"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      {shownDbError ? (
        <div className="rounded-2xl border border-[#d8b4b4] bg-[#faf0ee] p-4 shadow-lg">
          <p className="text-[13px] font-semibold text-[#8a3d3d]">
            On-device library unavailable
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-600">{shownDbError}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex h-10 flex-1 items-center justify-center rounded-xl bg-[#8a3d3d] text-[13.5px] font-medium text-cream-50 hover:bg-[#753333]"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={() => setHiddenError(shownDbError)}
              className="flex h-10 flex-1 items-center justify-center rounded-xl border border-[#8a3d3d] text-[13.5px] font-medium text-[#8a3d3d] hover:bg-[#f3e2de]"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
