"use client";

import { Grip, LayoutGrid, List } from "lucide-react";

export type LibraryView = "list" | "grid" | "covers";

const ORDER: LibraryView[] = ["list", "grid", "covers"];

const META: Record<LibraryView, { label: string; icon: typeof List }> = {
  list: { label: "Card view", icon: List },
  grid: { label: "Grid view", icon: LayoutGrid },
  covers: { label: "Cover view", icon: Grip },
};

export function nextLibraryView(view: LibraryView): LibraryView {
  return ORDER[(ORDER.indexOf(view) + 1) % ORDER.length];
}

/**
 * One button, three states: each tap cycles list → grid → covers.
 * Shows the icon of the current view; same pill language as the filters.
 */
export default function LibraryViewToggle({
  view,
  onChange,
}: {
  view: LibraryView;
  onChange: (view: LibraryView) => void;
}) {
  const { label, icon: Icon } = META[view];
  return (
    <button
      aria-label={`Change view, currently ${label}`}
      title={label}
      onClick={() => onChange(nextLibraryView(view))}
      className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:text-ink-900 active:bg-cream-100"
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
    </button>
  );
}
