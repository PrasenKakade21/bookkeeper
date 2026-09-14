import { INTENSITY_LEVELS, intensityLevel } from "./intensity";

export interface WeekActivity {
  key: number;
  weekLabel: string;
  pages: number;
  minutes: number;
  future?: boolean;
}

interface WeeklyCubesProps {
  weeks: WeekActivity[];
  selectedKey: number | null;
  finishWeeks: Set<number>;
  minutesLabel: (minutes: number) => string;
  onSelect: (week: WeekActivity) => void;
}

/** GitHub-style week cubes for the year view; elapsed weeks are tappable for drill-down, future weeks render greyed out. */
export default function WeeklyCubes({
  weeks,
  selectedKey,
  finishWeeks,
  minutesLabel,
  onSelect,
}: WeeklyCubesProps) {
  const max = Math.max(1, ...weeks.map((w) => w.pages));
  const activeWeeks = weeks.filter((w) => w.pages > 0).length;
  const labelFor = (w: WeekActivity) => {
    const pages = `${w.pages} ${w.pages === 1 ? "page" : "pages"}`;
    const time = w.minutes > 0 ? ` · ${minutesLabel(w.minutes)}` : "";
    const finished = finishWeeks.has(w.key) ? " · finished a book" : "";
    return `Week of ${w.weekLabel}: ${pages}${time}${finished}`;
  };

  return (
    <>
      <div
        className="mt-3 grid gap-[3px]"
        style={{ gridTemplateColumns: "repeat(auto-fill, 1rem)" }}
        role="img"
        aria-label={`Pages per week. Active weeks: ${activeWeeks}.`}
      >
        {weeks.map((w) =>
          w.future ? (
            <span
              key={w.key}
              title={`Week of ${w.weekLabel}: upcoming`}
              aria-label={`Week of ${w.weekLabel}: upcoming`}
              className="h-4 w-4 shrink-0 rounded-[4px] bg-ink-400/30"
            />
          ) : (
            <button
              key={w.key}
              type="button"
              onClick={() => onSelect(w)}
              title={labelFor(w)}
              aria-label={labelFor(w)}
              aria-pressed={w.key === selectedKey}
              className={`relative h-4 w-4 shrink-0 rounded-[4px] transition-transform ${INTENSITY_LEVELS[intensityLevel(w.pages, max)]} ${
                w.key === selectedKey ? "ring-2 ring-forest-700 ring-offset-1 ring-offset-card" : ""
              }`}
            >
              {w.key === selectedKey && (
                <span className="absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded border border-line bg-card px-1 py-px text-[10px] font-medium text-ink-700">
                  {w.pages} {w.pages === 1 ? "page" : "pages"}
                </span>
              )}
              {finishWeeks.has(w.key) && w.pages > 0 && (
                <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-card" />
              )}
            </button>
          ),
        )}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-ink-400">
        <span>Less</span>
        {INTENSITY_LEVELS.map((c, i) => (
          <span key={i} className={`h-2.5 w-2.5 rounded-[3px] ${c}`} />
        ))}
        <span>More</span>
      </div>
    </>
  );
}
