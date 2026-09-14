/** Shared GitHub-style intensity scale for the stats cube grids. */
export const INTENSITY_LEVELS = [
  "bg-cream-200",
  "bg-forest-500/25",
  "bg-forest-500/50",
  "bg-forest-600/70",
  "bg-forest-700",
];

/** Quartile level of `pages` relative to `max` (0 = empty). */
export function intensityLevel(pages: number, max: number): number {
  if (pages <= 0) return 0;
  const q = pages / Math.max(1, max);
  if (q <= 0.25) return 1;
  if (q <= 0.5) return 2;
  if (q <= 0.75) return 3;
  return 4;
}
