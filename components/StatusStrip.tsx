import Link from "next/link";
import { BookOpen, BookOpenText, Bookmark, Package } from "lucide-react";
import { getOwnershipCounts, getStatusCounts, type Book } from "@/data/books";

const READING_CARDS = [
  {
    key: "read" as const,
    label: "Read",
    icon: BookOpen,
    chip: "bg-[#eef2e8] text-[#435c46] dark:bg-[#2c3830] dark:text-[#9db8a1]",
    href: "/library?status=read",
  },
  {
    key: "reading" as const,
    label: "Reading",
    icon: BookOpenText,
    chip: "bg-[#eef2e8] text-[#435c46] dark:bg-[#2c3830] dark:text-[#9db8a1]",
    href: "/library?status=reading",
  },
  {
    key: "want-to-read" as const,
    label: "Want to Read",
    icon: Bookmark,
    chip: "bg-[#e9eefb] text-[#4a5f8a] dark:bg-[#2b3348] dark:text-[#9db1d6]",
    href: "/library?status=want-to-read",
  },
];

const OWNED_CARD = {
  label: "Owned",
  icon: Package,
  chip: "bg-[#fdf3e3] text-[#9c6644] dark:bg-[#3d3323] dark:text-[#d3a976]",
  href: "/library?ownership=owned",
};

export default function StatusStrip({ books }: { books: Book[] }) {
  const reading = getStatusCounts(books);
  const owned = getOwnershipCounts(books).owned;
  return (
    <div className="grid grid-cols-4 gap-2">
      {READING_CARDS.map(({ key, label, icon: Icon, chip, href }) => (
        <Link
          key={key}
          href={href}
          aria-label={`View ${label} books in library`}
          className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-card px-1 py-3 transition-colors hover:bg-cream-100/60"
          style={{ boxShadow: "0 1px 2px rgba(43,42,38,0.05)" }}
        >
          <span className={`flex h-8 w-8 items-center justify-center rounded-full ${chip}`}>
            <Icon className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <span className="text-center text-[10.5px] font-medium leading-tight text-ink-600">{label}</span>
          <span className="font-serif-display text-[17px] font-semibold leading-none text-ink-900">
            {reading[key]}
          </span>
        </Link>
      ))}
      <Link
        href={OWNED_CARD.href}
        aria-label="View owned books in library"
        className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-card px-1 py-3 transition-colors hover:bg-cream-100/60"
        style={{ boxShadow: "0 1px 2px rgba(43,42,38,0.05)" }}
      >
        <span className={`flex h-8 w-8 items-center justify-center rounded-full ${OWNED_CARD.chip}`}>
          <OWNED_CARD.icon className="h-4 w-4" strokeWidth={1.8} />
        </span>
        <span className="text-center text-[10.5px] font-medium leading-tight text-ink-600">{OWNED_CARD.label}</span>
        <span className="font-serif-display text-[17px] font-semibold leading-none text-ink-900">
          {owned}
        </span>
      </Link>
    </div>
  );
}
