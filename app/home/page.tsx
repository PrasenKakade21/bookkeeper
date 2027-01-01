"use client";

import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import BookListRow from "@/components/BookListRow";
import CurrentlyReadingCard from "@/components/CurrentlyReadingCard";
import Greeting from "@/components/Greeting";
import SectionHeader from "@/components/SectionHeader";
import StatusStrip from "@/components/StatusStrip";
import {
  getCurrentlyReading,
  getRecentlyAdded,
  getWantToRead,
} from "@/data/books";
import { useBooks } from "@/store/books";

export default function Home() {
  const { books } = useBooks();
  const currentlyReading = getCurrentlyReading(books);
  const [featured, ...alsoReading] = currentlyReading;
  const wantToRead = getWantToRead(books);
  const recentlyAdded = getRecentlyAdded(books, 4);

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <div className="mx-auto min-h-dvh w-full max-w-5xl pb-32 md:pb-12">
        <main className="px-5 pt-6 sm:px-8 md:pt-8">
          <Greeting />

          <div className="mt-5">
            <StatusStrip books={books} />
          </div>

          <div className="mt-7 lg:grid lg:grid-cols-12 lg:items-start lg:gap-8">
            <section aria-labelledby="currently-reading" className="lg:col-span-7">
              <div id="currently-reading">
                <SectionHeader title="Currently Reading" />
              </div>
              {featured ? (
                <CurrentlyReadingCard book={featured} />
              ) : (
                <p className="rounded-3xl border border-dashed border-line bg-card p-5 text-center text-[13px] text-ink-600">
                  Nothing in progress — pick something quiet to begin.
                </p>
              )}
              {alsoReading.length > 0 ? (
                <div className="mt-3 rounded-3xl border border-line bg-card px-4 py-2">
                  <ul>
                    {alsoReading.map((b) => (
                      <BookListRow key={b.id} book={b} />
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <div className="mt-7 space-y-7 lg:col-span-5 lg:mt-0">
              <section aria-labelledby="want-to-read">
                <div id="want-to-read">
                  <SectionHeader title="Want to Read" action="See all" href="/library?status=want-to-read" />
                </div>
                {wantToRead.length > 0 ? (
                  <div className="rounded-3xl border border-line bg-card px-4 py-2" style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}>
                    <ul>
                      {wantToRead.map((b) => (
                        <BookListRow key={b.id} book={b} />
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="rounded-3xl border border-dashed border-line bg-card p-5 text-center text-[13px] text-ink-600">
                    Your shelf is empty —{" "}
                    <Link href="/add" className="font-medium text-forest-600 hover:text-forest-700">
                      add your first book
                    </Link>
                    .
                  </p>
                )}
              </section>

              {recentlyAdded.length > 0 ? (
                <section aria-labelledby="recently-added">
                  <div id="recently-added">
                    <SectionHeader title="Recently Added" action="See all" href="/library" />
                  </div>
                  <div className="rounded-3xl border border-line bg-card px-4 py-2" style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}>
                    <ul>
                      {recentlyAdded.map((b) => (
                        <BookListRow key={b.id} book={b} showStatus />
                      ))}
                    </ul>
                  </div>
                </section>
              ) : null}
            </div>
          </div>

          <p className="mt-8 text-center font-serif-display text-[13px] italic text-ink-400">
            “You do not rise to the level of your goals. You fall to the level of your systems.”
          </p>
        </main>
      </div>

      <BottomNav active="home" />
    </div>
  );
}
