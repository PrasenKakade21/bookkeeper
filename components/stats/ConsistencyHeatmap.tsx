import type { HeatmapDay } from "@/data/books";
import { INTENSITY_LEVELS, intensityLevel } from "./intensity";

interface ConsistencyHeatmapProps {
  days: HeatmapDay[];
  padStart: number;
  selectedKey: number | null;
  onSelect: (key: number) => void;
}

/** GitHub-style day grid of the last 16 weeks; cells drill into the day. */
export default function ConsistencyHeatmap({
  days,
  padStart,
  selectedKey,
  onSelect,
}: ConsistencyHeatmapProps) {
  const max = Math.max(1, ...days.map((d) => d.pages));
  const levelOf = (pages: number) => intensityLevel(pages, max);
  const cells: (HeatmapDay | null)[] = [
    ...Array<null>(padStart).fill(null),
    ...days,
  ];
  const weeks: (HeatmapDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const labelFor = (d: HeatmapDay) =>
    `${new Date(d.key).toLocaleDateString("en-US", { month: "short", day: "numeric" })}: ${
      d.pages
    } ${d.pages === 1 ? "page" : "pages"}`;

  return (
    <section
      aria-label="Reading consistency, last 16 weeks"
      className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
          Consistency
        </h2>
        <p className="text-[12px] tabular-nums text-ink-400">last 16 weeks</p>
      </div>
      <div
        className="mt-3 flex gap-[3px]"
        role="img"
        aria-label={`Daily pages, last 16 weeks. Active days: ${days.filter((d) => d.pages > 0).length}.`}
      >
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-1 flex-col gap-[3px]">
            {week.map((d, di) =>
              d === null ? (
                <span key={`pad-${di}`} className="aspect-square w-full" />
              ) : (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => onSelect(d.key)}
                  title={labelFor(d)}
                  aria-label={labelFor(d)}
                  className={`aspect-square w-full rounded-[4px] transition-transform ${INTENSITY_LEVELS[levelOf(d.pages)]} ${
                    d.key === selectedKey ? "ring-2 ring-forest-700 ring-offset-1 ring-offset-card" : ""
                  }`}
                />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-ink-400">
        <span>Less</span>
        {INTENSITY_LEVELS.map((c, i) => (
          <span key={i} className={`h-2.5 w-2.5 rounded-[3px] ${c}`} />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}
