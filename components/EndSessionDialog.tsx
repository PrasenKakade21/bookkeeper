"use client";

import { useEffect, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";

export interface EndSessionResult {
  toPage: number;
  minutes: number;
}

/**
 * Bottom-sheet popup shown when ending a live session. Page reached defaults
 * to one page ahead; minutes default to the measured elapsed time — both
 * editable before saving.
 */
export default function EndSessionDialog({
  startPage,
  maxPage,
  defaultMinutes,
  onClose,
  onSave,
}: {
  startPage: number;
  maxPage: number;
  defaultMinutes: number;
  onClose: () => void;
  onSave: (result: EndSessionResult) => void;
}) {
  const [target, setTarget] = useState(() => Math.min(maxPage, startPage + 1));
  const [minutes, setMinutes] = useState(() => Math.max(1, defaultMinutes));
  const delta = target - startPage;

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const clampTarget = (t: number) => Math.min(maxPage, Math.max(startPage, t));

  const commitMinutes = (value: string) => {
    const n = parseInt(value.replace(/[^0-9]/g, ""), 10);
    setMinutes(Number.isFinite(n) ? Math.min(720, Math.max(0, n)) : 0);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink-900/45"
      role="dialog"
      aria-modal="true"
      aria-label="End reading session"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[430px] rounded-t-[28px] bg-cream-50 px-5 pb-8 pt-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-cream-300" aria-hidden />
        <h2 className="font-serif-display text-center text-[20px] font-semibold text-ink-900">
          End Session
        </h2>
        <p className="mt-0.5 text-center text-[13px] text-ink-600">
          Started on page {startPage} — how did it go?
        </p>

        <p className="mb-1.5 mt-5 text-[13px] font-medium text-ink-900">What page did you reach?</p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => setTarget((t) => clampTarget(t - 1))}
            disabled={target <= startPage}
            aria-label="One page less"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100 disabled:opacity-35"
          >
            <Minus className="h-4 w-4" strokeWidth={2} />
          </button>
          <div
            aria-live="polite"
            className="font-serif-display min-w-28 rounded-2xl border border-line bg-card px-4 py-2.5 text-center text-[24px] font-semibold tabular-nums text-ink-900"
          >
            {target}
          </div>
          <button
            onClick={() => setTarget((t) => clampTarget(t + 1))}
            disabled={target >= maxPage}
            aria-label="One page more"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100 disabled:opacity-35"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
        <p className="font-serif-display mt-2 text-center text-[13.5px] italic text-ink-600">
          {delta > 0 ? `That's ${delta} ${delta === 1 ? "page" : "pages"}` : "Move the marker to your new page"}
        </p>

        <p className="mb-1.5 mt-5 text-[13px] font-medium text-ink-900">Time taken (minutes)</p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => setMinutes((m) => Math.max(0, m - 1))}
            disabled={minutes <= 0}
            aria-label="One minute less"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100 disabled:opacity-35"
          >
            <Minus className="h-4 w-4" strokeWidth={2} />
          </button>
          <input
            value={minutes}
            onChange={(e) => commitMinutes(e.target.value)}
            aria-label="Minutes spent reading"
            inputMode="numeric"
            autoComplete="off"
            className="font-serif-display min-w-28 rounded-2xl border border-line bg-card px-4 py-2.5 text-center text-[24px] font-semibold tabular-nums text-ink-900 outline-none focus:border-forest-500"
          />
          <button
            onClick={() => setMinutes((m) => Math.min(720, m + 1))}
            aria-label="One minute more"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <button
          onClick={() => onSave({ toPage: target, minutes: Math.max(1, minutes) })}
          disabled={delta <= 0}
          className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="h-5 w-5" strokeWidth={2.2} />
          Save Session
        </button>
        <button
          onClick={onClose}
          className="mt-2 h-11 w-full rounded-2xl text-[14px] font-medium text-ink-600 transition-colors hover:bg-cream-100"
        >
          Keep Reading
        </button>
      </div>
    </div>
  );
}
