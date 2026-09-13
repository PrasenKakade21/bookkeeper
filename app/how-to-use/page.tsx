import BackButton from "@/components/BackButton";

const SECTIONS: { title: string; body: string }[] = [
  {
    title: "Add books",
    body: "Tap + in the library header to search Open Library by title or author, or scan a barcode. Found books land in Want to Read so you can shelve first and sort later.",
  },
  {
    title: "Track where each book stands",
    body: "Every book has two axes: a reading status (Want to Read, Reading, Read) and an ownership state (Owned, Want to Buy, Lent Out, Borrowed). Change them from the book's detail page.",
  },
  {
    title: "Log reading sessions",
    body: "Open a book you're reading and start a timed session with your current page. Stopping the session records your minutes and progress automatically.",
  },
  {
    title: "Remember who has what",
    body: "Mark a book Lent Out or Borrowed and note the person's name, the date, and an optional return-by date. The library shows who at a glance.",
  },
  {
    title: "Sync and backups",
    body: "Sign in to sync your ledger privately to the cloud, and export a JSON backup anytime from Profile → Backups.",
  },
];

export default function HowToUsePage() {
  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/profile" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              How to Use
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <div className="mt-6 flex flex-col gap-3">
            {SECTIONS.map((s, i) => (
              <section
                key={s.title}
                aria-label={s.title}
                className="rounded-3xl border border-line bg-card px-4 py-4"
                style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
              >
                <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
                  <span className="mr-2 tabular-nums text-ink-400">{i + 1}.</span>
                  {s.title}
                </h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">{s.body}</p>
              </section>
            ))}
          </div>

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            A calmer mind, one book at a time.
          </p>
        </main>
      </div>
    </div>
  );
}
