import DeltaChip from "./DeltaChip";

interface HeroCardProps {
  pages: number;
  finishedCount: number;
  delta: string | null;
  prevLabel: string;
  rangeLabel: string;
  caption: string;
}

/** The page hero: one big pages number with finished count, delta and caption. */
export default function HeroCard({
  pages,
  finishedCount,
  delta,
  prevLabel,
  rangeLabel,
  caption,
}: HeroCardProps) {
  return (
    <section
      aria-label={`Reading summary, ${rangeLabel}`}
      className="mt-5 rounded-3xl border border-line bg-card px-5 py-5"
      style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium uppercase tracking-wide text-ink-400">{rangeLabel}</p>
        <DeltaChip delta={delta} prevLabel={prevLabel} />
      </div>
      <p className="mt-2 font-serif-display text-[44px] font-semibold tabular-nums leading-none text-ink-900">
        {pages.toLocaleString("en-US")}
      </p>
      <p className="mt-1.5 text-[13.5px] text-ink-600">
        pages read · {finishedCount} {finishedCount === 1 ? "book" : "books"} finished
      </p>
      {caption ? <p className="mt-2 text-[12.5px] italic text-ink-400">{caption}</p> : null}
    </section>
  );
}
