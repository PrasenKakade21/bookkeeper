import Link from "next/link";
import { ChevronRight } from "lucide-react";

export default function SectionHeader({
  title,
  action,
  href,
  onAction,
}: {
  title: string;
  action?: string;
  href?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="font-serif-display text-[19px] font-semibold text-ink-900">{title}</h2>
      {action ? (
        href ? (
          <Link
            href={href}
            className="flex items-center gap-0.5 text-[12.5px] font-medium text-ink-600 transition-colors hover:text-forest-700"
          >
            {action}
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        ) : (
          <button
            onClick={onAction}
            className="flex items-center gap-0.5 text-[12.5px] font-medium text-ink-600 transition-colors hover:text-forest-700"
          >
            {action}
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        )
      ) : null}
    </div>
  );
}
