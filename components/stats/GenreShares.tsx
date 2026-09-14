interface GenreSharesProps {
  genres: { genre: string; count: number }[];
  /** All active books in range (genres may be truncated to top 5). */
  totalBooks: number;
  rangeLabel: string;
}

/** Genre mix as share-of-active-books, with a diversity line. */
export default function GenreShares({ genres, totalBooks, rangeLabel }: GenreSharesProps) {
  const total = genres.reduce((sum, g) => sum + g.count, 0);
  if (genres.length === 0) {
    return (
      <section
        aria-label="Most read genres"
        className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
            Most Read Genres
          </h2>
          <p className="text-[12px] tabular-nums text-ink-400">{rangeLabel}</p>
        </div>
        <p className="py-4 text-center text-[13px] text-ink-600">
          No reading activity {rangeLabel === "This week" ? "this week" : `in ${rangeLabel}`} yet.
        </p>
      </section>
    );
  }
  return (
    <section
      aria-label="Most read genres"
      className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
          Most Read Genres
        </h2>
        <p className="text-[12px] tabular-nums text-ink-400">{rangeLabel}</p>
      </div>
      <ul className="mt-3 flex flex-col gap-2.5">
        {genres.map((g) => {
          const share = Math.round((g.count / total) * 100);
          return (
            <li key={g.genre} className="flex items-center gap-3">
              <span className="w-24 shrink-0 truncate text-[12.5px] text-ink-600">{g.genre}</span>
              <div className="h-[9px] flex-1 overflow-hidden rounded-full bg-cream-200">
                <div
                  className="h-full rounded-full bg-forest-600/80"
                  style={{ width: `${Math.max(8, (g.count / genres[0].count) * 100)}%` }}
                />
              </div>
              <span className="w-9 shrink-0 text-right text-[12.5px] font-semibold tabular-nums text-ink-900">
                {share}%
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-center text-[12.5px] italic text-ink-400">
        Across {genres.length} {genres.length === 1 ? "genre" : "genres"} · {totalBooks}{" "}
        {totalBooks === 1 ? "book" : "books"}
      </p>
    </section>
  );
}
