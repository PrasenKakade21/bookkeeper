export interface Tile {
  label: string;
  value: string;
}

interface TileGroupProps {
  title: string;
  tiles: Tile[];
}

/** A labeled group of three compact stat tiles (Volume / Consistency). */
export default function TileGroup({ title, tiles }: TileGroupProps) {
  return (
    <section aria-label={title} className="mt-5">
      <h2 className="px-1 text-[12px] font-medium uppercase tracking-wide text-ink-400">
        {title}
      </h2>
      <div className="mt-2 grid grid-cols-3 gap-2.5">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-3xl border border-line bg-card px-3 py-3.5">
            <p className="truncate font-serif-display text-[19px] font-semibold tabular-nums leading-none text-ink-900">
              {t.value}
            </p>
            <p className="mt-1.5 text-[11.5px] leading-tight text-ink-600">{t.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
