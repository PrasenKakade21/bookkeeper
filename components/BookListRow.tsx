import Link from "next/link";
import { Clock, TriangleAlert } from "lucide-react";
import BookCover from "./BookCover";
import {
  KIND_LABEL,
  OWNERSHIP_LABEL,
  STATUS_LABEL,
  formatLoanDate,
  hasLoan,
  isDueSoon,
  isOverdue,
  type Book,
  type Ownership,
} from "@/data/books";

const PILL: Record<Book["status"], string> = {
  read: "bg-[#eef2e8] text-[#435c46] dark:bg-[#2c3830] dark:text-[#9db8a1]",
  reading: "bg-[#eef2e8] text-[#435c46] dark:bg-[#2c3830] dark:text-[#9db8a1]",
  "want-to-read": "bg-[#e9eefb] text-[#4a5f8a] dark:bg-[#2b3348] dark:text-[#9db1d6]",
};

const OWNERSHIP_PILL: Record<Ownership, string> = {
  owned: "bg-[#eef2e8] text-[#435c46] dark:bg-[#2c3830] dark:text-[#9db8a1]",
  "want-to-buy": "bg-[#fdf3e3] text-[#9c6644] dark:bg-[#3d3323] dark:text-[#d3a976]",
  lent: "bg-[#f6e8e8] text-[#9a5b5b] dark:bg-[#3d2b2b] dark:text-[#d69f9f]",
  borrowed: "bg-[#e9eefb] text-[#4a5f8a] dark:bg-[#2b3348] dark:text-[#9db1d6]",
};

export function StatusPill({ status }: { status: Book["status"] }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-2.5 py-[3px] text-[11px] font-medium ${PILL[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function EbookPill({ kind }: { kind: Book["kind"] }) {
  if (kind !== "ebook") return null;
  return (
    <span className="inline-flex w-fit items-center rounded-full bg-cream-100 px-2.5 py-[3px] text-[11px] font-semibold text-ink-600 dark:bg-cream-300/10">
      {KIND_LABEL.ebook}
    </span>
  );
}

export function OwnershipPill({
  ownership,
  loanName,
  loanReturnBy,
}: {
  ownership: Ownership;
  loanName?: string;
  loanReturnBy?: number;
}) {
  const name = loanName?.trim();
  const base =
    ownership === "lent" && name
      ? `Lent to ${name}`
      : ownership === "borrowed" && name
        ? `Borrowed from ${name}`
        : OWNERSHIP_LABEL[ownership];
  const overdue = isOverdue({ ownership, loanReturnBy });
  const dueSoon = !overdue && isDueSoon({ ownership, loanReturnBy });
  const due = hasLoan(ownership) ? formatLoanDate(loanReturnBy) : "";
  const label =
    hasLoan(ownership) && due
      ? overdue
        ? `${base} · overdue ${due}`
        : `${base} · due ${due}`
      : base;
  const tone = overdue
    ? "bg-[#f3d4d4] text-[#7d2f2f] dark:bg-[#5a3030] dark:text-[#f0c4c4]"
    : dueSoon
      ? "bg-[#fdf3e3] text-[#9c6644] dark:bg-[#3d3323] dark:text-[#d3a976]"
      : OWNERSHIP_PILL[ownership];
  return (
    <span
      title={label}
      className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-[3px] text-[11px] font-medium ${tone} ${overdue ? "font-semibold" : ""}`}
    >
      {overdue ? (
        <TriangleAlert className="h-3 w-3 shrink-0" strokeWidth={2.2} />
      ) : dueSoon ? (
        <Clock className="h-3 w-3 shrink-0" strokeWidth={2.2} />
      ) : null}
      {label}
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
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <StatusPill status={book.status} />
              <EbookPill kind={book.kind} />
              {book.ownership ? (
                <OwnershipPill
                  ownership={book.ownership}
                  loanName={book.loanName}
                  loanReturnBy={book.loanReturnBy}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
