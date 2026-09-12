"use client";

import Link from "next/link";
import { ChevronRight, Heart, Settings } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import ExportLibraryButton from "@/components/ExportLibraryButton";
import ReadingGoalCard from "@/components/ReadingGoalCard";
import SyncSection from "@/components/SyncSection";
import { useBooks } from "@/store/books";

export default function ProfilePage() {
  const { books } = useBooks();
  const readCount = books.filter((b) => b.status === "read").length;
  const wishlist = books.filter(
    (b) => b.status === "want-to-buy" || b.status === "want-to-read",
  );

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-32 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <header className="flex items-start justify-between gap-3">
            <h1 className="font-serif-display text-[26px] font-semibold leading-tight text-ink-900">
              Profile
            </h1>
            <button
              type="button"
              title="Settings — coming soon"
              aria-disabled="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-400 opacity-70"
            >
              <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </button>
          </header>

          <div className="mt-5 flex items-center gap-4">
            <span
              aria-hidden
              className="font-serif-display flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-forest-600 text-[26px] font-semibold text-cream-50"
              style={{ boxShadow: "0 10px 24px -12px rgba(55,78,59,0.7)" }}
            >
              P
            </span>
            <div className="min-w-0">
              <p className="font-serif-display text-[19px] font-semibold text-ink-900">Prasen</p>
              <p className="mt-0.5 text-[13px] text-ink-600">More books. A calmer mind.</p>
              <p className="mt-1 text-[12px] tabular-nums text-ink-400">
                {books.length} {books.length === 1 ? "book" : "books"} in your ledger
              </p>
            </div>
          </div>

          <div className="mt-5">
            <ReadingGoalCard booksRead={readCount} initialTarget={12} />
          </div>

          <div className="mt-4">
            <SyncSection />
          </div>

          <nav
            aria-label="Profile options"
            className="mt-4 divide-y divide-cream-200 rounded-3xl border border-line bg-card"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            <Link
              href="/library"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                <Heart className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <span className="flex-1 text-[14px] font-medium text-ink-900">My Wishlist</span>
              <span className="text-[12px] tabular-nums text-ink-400">
                {wishlist.length} {wishlist.length === 1 ? "book" : "books"}
              </span>
              <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
            </Link>

            <ExportLibraryButton books={books} />

            <button
              type="button"
              title="Settings — coming soon"
              aria-disabled="true"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left opacity-70"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <span className="flex-1 text-[14px] font-medium text-ink-900">Settings</span>
              <span className="rounded-full bg-cream-100 px-2.5 py-1 text-[11px] font-medium text-ink-400">
                Soon
              </span>
            </button>
          </nav>

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            A calmer mind, one book at a time.
          </p>
        </main>

        <BottomNav active="profile" />
      </div>
    </div>
  );
}
