"use client";

import { useState } from "react";
import { Check, Pencil } from "lucide-react";

function messageFor(pct: number): string {
  if (pct >= 100) return "Goal complete — savour it.";
  if (pct >= 75) return "Almost there.";
  if (pct >= 50) return "Halfway there!";
  if (pct >= 25) return "Finding your rhythm.";
  if (pct > 0) return "A quiet beginning.";
  return "A fresh page awaits.";
}

function GoalRing({ read, target }: { read: number; target: number }) {
  const pct = target > 0 ? Math.min(100, Math.round((read / target) * 100)) : 0;
  const r = 58;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[148px] w-[148px]" role="img" aria-label={`${read} of ${target} books read`}>
      <svg viewBox="0 0 148 148" className="h-full w-full -rotate-90">
        <circle cx="74" cy="74" r={r} fill="none" strokeWidth="13" className="stroke-cream-200" />
        <circle
          cx="74"
          cy="74"
          r={r}
          fill="none"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * pct) / 100}
          className="stroke-forest-600 transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="font-serif-display text-[26px] font-semibold tabular-nums leading-none text-ink-900">
          {read} <span className="text-ink-400">/ {target}</span>
        </p>
        <p className="mt-1 text-[12px] text-ink-600">books</p>
      </div>
    </div>
  );
}

/**
 * Yearly reading goal with a locally editable target (no backend yet).
 */
export default function ReadingGoalCard({
  booksRead,
  initialTarget = 12,
}: {
  booksRead: number;
  initialTarget?: number;
}) {
  const [target, setTarget] = useState(initialTarget);
  const [editing, setEditing] = useState(false);
  const pct = target > 0 ? Math.min(100, Math.round((booksRead / target) * 100)) : 0;

  return (
    <section
      aria-labelledby="reading-goal"
      className="rounded-3xl border border-line bg-card p-5"
      style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
    >
      <div className="flex items-center justify-between">
        <h2 id="reading-goal" className="font-serif-display text-[17px] font-semibold text-ink-900">
          Reading Goal
        </h2>
        <button
          onClick={() => setEditing((v) => !v)}
          aria-expanded={editing}
          className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-medium text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900"
        >
          {editing ? (
            <>
              <Check className="h-3.5 w-3.5" strokeWidth={2} />
              Done
            </>
          ) : (
            <>
              <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
              Edit
            </>
          )}
        </button>
      </div>

      <div className="mt-2 flex flex-col items-center">
        <GoalRing read={booksRead} target={target} />
        {editing ? (
          <div className="mt-3 flex items-center gap-3" aria-label="Edit yearly goal">
            <button
              onClick={() => setTarget((t) => Math.max(1, t - 1))}
              disabled={target <= 1}
              aria-label="Decrease goal"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-[18px] text-ink-600 transition-colors hover:bg-cream-100 disabled:opacity-40"
            >
              −
            </button>
            <span className="min-w-20 text-center text-[13.5px] tabular-nums text-ink-900">
              {target} / year
            </span>
            <button
              onClick={() => setTarget((t) => Math.min(100, t + 1))}
              disabled={target >= 100}
              aria-label="Increase goal"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-[18px] text-ink-600 transition-colors hover:bg-cream-100 disabled:opacity-40"
            >
              +
            </button>
          </div>
        ) : (
          <p className="font-serif-display mt-3 text-[14px] italic text-ink-600">
            {messageFor(pct)}
          </p>
        )}
      </div>
    </section>
  );
}
