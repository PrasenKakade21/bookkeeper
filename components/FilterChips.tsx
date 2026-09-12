import { STATUS_LABEL, type BookStatus } from "@/data/books";

export type LibraryFilter = "all" | BookStatus;

export const LIBRARY_FILTERS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "read", label: STATUS_LABEL.read },
  { key: "reading", label: STATUS_LABEL.reading },
  { key: "want-to-read", label: STATUS_LABEL["want-to-read"] },
  { key: "want-to-buy", label: STATUS_LABEL["want-to-buy"] },
  { key: "already-bought", label: STATUS_LABEL["already-bought"] },
];

export default function FilterChips({
  value,
  onChange,
}: {
  value: LibraryFilter;
  onChange: (f: LibraryFilter) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter by status"
      className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1"
      style={{ scrollbarWidth: "none" }}
    >
      {LIBRARY_FILTERS.map((f) => {
        const selected = f.key === value;
        return (
          <button
            key={f.key}
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(f.key)}
            className={`shrink-0 rounded-full border px-3.5 py-[7px] text-[12.5px] font-medium transition-colors ${
              selected
                ? "border-forest-600 bg-forest-600 text-cream-50"
                : "border-line bg-card text-ink-600 hover:border-cream-300 hover:text-ink-900"
            }`}
          >
            {f.label}
          </button>
        );
      })}
    </div>
  );
}
