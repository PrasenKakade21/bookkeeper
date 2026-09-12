import Link from "next/link";
import { Ellipsis } from "lucide-react";
import BookCover from "./BookCover";
import { STATUS_LABEL, type Book } from "@/data/books";

const PILL: Record<Book["status"], { bg: string; ink: string }> = {
  read: { bg: "#eef2e8", ink: "#435c46" },
  reading: { bg: "#eef2e8", ink: "#435c46" },
  "want-to-read": { bg: "#e9eefb", ink: "#4a5f8a" },
  "want-to-buy": { bg: "#fdf3e3", ink: "#9c6644" },
  "already-bought": { bg: "#f6e8e8", ink: "#9a5b5b" },
};

export function StatusPill({ status }: { status: Book["status"] }) {
  const c = PILL[status];
  return (
    <span
      className="inline-flex w-fit items-center rounded-full px-2.5 py-[3px] text-[11px] font-medium"
      style={{ backgroundColor: c.bg, color: c.ink }}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export default function BookListRow({
  book,
  showStatus = false,
}: {
  book: Book;
  showStatus?: boolean;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-cream-200 py-3 last:border-0 last:pb-1 first:pt-1">
      <Link
        href={`/book/${book.id}`}
        aria-label={`View details for ${book.title}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl transition-colors hover:bg-cream-100/60"
      >
        <BookCover book={book} size="row" />
        <div className="min-w-0 flex-1 py-0.5">
          <p className="truncate font-serif-display text-[15px] font-semibold text-ink-900">
            {book.title}
          </p>
          <p className="truncate text-[12.5px] text-ink-600">{book.author}</p>
          {showStatus ? (
            <div className="mt-1.5">
              <StatusPill status={book.status} />
            </div>
          ) : null}
        </div>
      </Link>
      <button
        aria-label={`More options for ${book.title}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-600"
      >
        <Ellipsis className="h-4 w-4" strokeWidth={2} />
      </button>
    </li>
  );
}
