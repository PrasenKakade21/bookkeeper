import { BookOpen, Bookmark, ShoppingBag, ShoppingCart } from "lucide-react";
import { getStatusCounts, type Book } from "@/data/books";

const CARDS = [
  {
    key: "read" as const,
    label: "Read",
    icon: BookOpen,
    bg: "#eef2e8",
    ink: "#435c46",
  },
  {
    key: "want-to-read" as const,
    label: "Want to Read",
    icon: Bookmark,
    bg: "#fdf3e3",
    ink: "#9c6644",
  },
  {
    key: "want-to-buy" as const,
    label: "Want to Buy",
    icon: ShoppingCart,
    bg: "#eef3f6",
    ink: "#4a6b7c",
  },
  {
    key: "already-bought" as const,
    label: "Already Bought",
    icon: ShoppingBag,
    bg: "#f6e8e8",
    ink: "#9a5b5b",
  },
];

export default function StatusStrip({ books }: { books: Book[] }) {
  const counts = getStatusCounts(books);
  return (
    <div className="grid grid-cols-4 gap-2">
      {CARDS.map(({ key, label, icon: Icon, bg, ink }) => (
        <div
          key={key}
          className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-card px-1 py-3"
          style={{ boxShadow: "0 1px 2px rgba(43,42,38,0.05)" }}
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: bg, color: ink }}
          >
            <Icon className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <span className="text-center text-[10.5px] font-medium leading-tight text-ink-600">{label}</span>
          <span className="font-serif-display text-[17px] font-semibold leading-none text-ink-900">
            {counts[key]}
          </span>
        </div>
      ))}
    </div>
  );
}
