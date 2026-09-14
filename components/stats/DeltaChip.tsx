interface DeltaChipProps {
  delta: string | null;
  prevLabel: string;
}

/** Period-over-period chip ("+18% vs last month"); hidden when delta is null. */
export default function DeltaChip({ delta, prevLabel }: DeltaChipProps) {
  if (!delta) return null;
  const positive = delta.startsWith("+");
  return (
    <span
      title={`Compared with ${prevLabel}`}
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
        positive ? "bg-forest-700/10 text-forest-700" : "bg-cream-200 text-ink-600"
      }`}
    >
      {delta}
      <span className="ml-1 font-medium opacity-70">vs {prevLabel}</span>
    </span>
  );
}
