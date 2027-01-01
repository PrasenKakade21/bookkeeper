"use client";

import { useEffect, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";

export interface EndSessionResult {
  toPage: number;
  minutes: number;
}

/**
 * Bottom-sheet popup shown when ending a live session. Page reached defaults
 * to one page ahead (or `defaultToPage` when the host tracked it, e.g. an
 * ebook reader mapping progress onto book pages); minutes default to the
 * measured elapsed time — both editable before saving. `onDiscard`, when
 * given, renders a way out that saves nothing.
 *
 * EPUB mode (`progressLabel` set): the page stepper is replaced with a fixed,
 * non-editable percent readout (EPUBs have no real pages); only the minutes
 * stay editable and saving lands on `defaultToPage ?? startPage`.
 * `allowSamePage` enables Save when the session ends where it started —
 * the time still counts, the position just doesn't move.
 */
export default function EndSessionDialog({
  startPage,
  maxPage,
  defaultMinutes,
  defaultToPage,
  progressLabel,
  startLabel,
  allowSamePage = false,
  onClose,
  onSave,
  onDiscard,
}: {
  startPage: number;
  maxPage: number;
  defaultMinutes: number;
  defaultToPage?: number;
  progressLabel?: string;
  startLabel?: string;
  allowSamePage?: boolean;
  onClose: () => void;
  onSave: (result: EndSessionResult) => void;
  onDiscard?: () => void;
}) {
  const percentMode = progressLabel != null;
  const [target, setTarget] = useState(() => {
    const prefill = defaultToPage ?? startPage + 1;
    return Math.min(maxPage, Math.max(startPage, prefill));
  });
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
      className="fixed inset-0 z-30 flex items-end justify-center bg-ink-900/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="End reading session"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-[28px] bg-cream-50 px-5 pb-8 pt-4 sm:rounded-[28px] sm:border sm:border-line sm:shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-cream-300 sm:hidden" aria-hidden />
        <h2 className="font-serif-display text-center text-[20px] font-semibold text-ink-900">
          End Session
        </h2>
        <p className="mt-0.5 text-center text-[13px] text-ink-600">
          {startLabel ?? `Started on page ${startPage}`} — how did it go?
        </p>

        {percentMode ? (
          <>
            <p className="mb-1.5 mt-5 text-[13px] font-medium text-ink-900">Where you reached</p>
            <div
              aria-live="polite"
              className="font-serif-display mx-auto w-fit min-w-28 rounded-2xl border border-line bg-card px-4 py-2.5 text-center text-[24px] font-semibold tabular-nums text-ink-900"
            >
              {progressLabel}
            </div>
            <p className="font-serif-display mt-2 text-center text-[13.5px] italic text-ink-600">
              Tracked automatically while you read
            </p>
          </>
        ) : (
          <>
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
          {delta > 0
            ? `That's ${delta} ${delta === 1 ? "page" : "pages"}`
            : allowSamePage
              ? "Same page as you started — your time still counts"
              : "Move the marker to your new page"}
        </p>
          </>
        )}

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
          onClick={() =>
            onSave({
              toPage: percentMode ? (defaultToPage ?? startPage) : target,
              minutes: Math.max(1, minutes),
            })
          }
          disabled={percentMode ? false : allowSamePage ? delta < 0 : delta <= 0}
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
        {onDiscard ? (
          <button
            onClick={onDiscard}
            className="mt-1 h-11 w-full rounded-2xl text-[13.5px] font-medium text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-600"
          >
            Discard session
          </button>
        ) : null}
      </div>
    </div>
  );
}
