import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  BookOpenText,
  Clock,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";

const FEATURES = [
  {
    icon: HardDrive,
    title: "On-device first",
    description:
      "Stored in an OPFS SQLite database right in your browser. Works completely offline and installs cleanly as a PWA.",
  },
  {
    icon: Clock,
    title: "Mindful reading sessions",
    description:
      "Track live reading time and page progress without streak guilt, push notifications, or social feeds.",
  },
  {
    icon: BookOpen,
    title: "Built-in ebook reader",
    description:
      "Open DRM-free EPUB, PDF, Kindle (MOBI/AZW3), FB2, and TXT files directly on your shelf with automatic position resume.",
  },
  {
    icon: BarChart3,
    title: "Quiet reading stats",
    description:
      "A 16-week consistency heatmap, weekday rhythm, yearly page cubes, and genre shares that reward reflection.",
  },
  {
    icon: Upload,
    title: "Bring your shelf",
    description:
      "Import Goodreads or StoryGraph CSV exports, scan ISBN barcodes with your camera, and fill details via Open Library.",
  },
  {
    icon: ShieldCheck,
    title: "Private & portable",
    description:
      "Opt-in cloud sync when you want multiple devices, full restorable JSON backups anytime, and self-serve account deletion.",
  },
] as const;

const PRINCIPLES = [
  {
    step: "01",
    title: "Open & start immediately",
    body: "No account wall, no onboarding quiz. Add a book, import a CSV, or attach an ebook and your ledger is ready.",
  },
  {
    step: "02",
    title: "Read at your own pace",
    body: "Start a quiet session timer, log pages when you close the cover, and keep track of books you lend or borrow.",
  },
  {
    step: "03",
    title: "Own every copy",
    body: "Everything stays on your device first. Sign in later if you want cloud sync, or download a full JSON backup anytime.",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-cream-50 text-ink-900">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 border-b border-line/80 bg-cream-50/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-600 text-cream-50">
              <BookOpenText className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </span>
            <span className="font-serif-display text-[19px] font-semibold tracking-tight text-ink-900">
              Bookkeeper
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-7 text-[14px] font-medium text-ink-600 md:flex">
            <a href="#features" className="transition-colors hover:text-ink-900">
              Features
            </a>
            <a href="#philosophy" className="transition-colors hover:text-ink-900">
              How it works
            </a>
            <Link href="/about/privacy" className="transition-colors hover:text-ink-900">
              Privacy
            </Link>
            <Link href="/login?next=/home" className="transition-colors hover:text-ink-900">
              Sign in
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login?next=/home"
              className="rounded-xl px-3 py-2 text-[13.5px] font-medium text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900 md:hidden"
            >
              Sign in
            </Link>
            <Link
              href="/home"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-forest-600 px-4 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
            >
              Open App
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-12 sm:px-8 sm:pb-24 sm:pt-18">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-1.5 text-[12px] font-medium text-forest-700 dark:text-ink-600">
                <Sparkles className="h-3.5 w-3.5 text-forest-600" strokeWidth={2} />
                On-device first · Free &amp; private
              </p>

              <h1 className="font-serif-display mt-5 text-[40px] font-semibold leading-[1.08] tracking-tight text-ink-900 sm:text-[54px]">
                A calm personal{" "}
                <span className="italic text-forest-700 dark:text-forest-500">book ledger.</span>
              </h1>

              <p className="font-serif-display mt-3 text-[19px] text-ink-600 sm:text-[21px]">
                More books. A calmer mind.
              </p>

              <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-ink-600">
                Track what you&apos;re reading, time quiet sessions, and read your own ebooks in one
                distraction-free place. Your library lives in an offline SQLite database on your
                device first — no account required, with optional cloud sync whenever you want it.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/home"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-forest-600 px-6 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
                >
                  Open Bookkeeper
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                </Link>
                <Link
                  href="/login?next=/home"
                  className="inline-flex h-12 items-center justify-center rounded-2xl border border-line bg-card px-6 text-[15px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
                >
                  Sign in to sync
                </Link>
              </div>

              <p className="mt-5 text-[12.5px] text-ink-400">
                Works offline · No ads or tracking · Export &amp; restore JSON anytime
              </p>
            </div>

            {/* Styled phone-frame preview */}
            <div className="lg:col-span-5">
              <div
                aria-label="Preview of the Bookkeeper shelf"
                className="mx-auto w-full max-w-[360px] rounded-[36px] border border-line bg-cream-100 p-3"
                style={{ boxShadow: "0 24px 60px -30px rgba(43,42,38,0.35)" }}
              >
                <div className="rounded-[28px] border border-line bg-cream-50 px-4 pb-5 pt-4">
                  {/* Top status bar mock */}
                  <div className="flex items-center justify-between text-[11px] font-medium text-ink-400">
                    <span>Good evening</span>
                    <span className="rounded-full bg-cream-100 px-2 py-0.5 text-[10.5px] text-ink-600">
                      On-device · Offline ready
                    </span>
                  </div>

                  <p className="font-serif-display mt-1.5 text-[21px] font-semibold text-ink-900">
                    Your Shelf
                  </p>

                  {/* Status strip */}
                  <div className="mt-3.5 grid grid-cols-3 gap-2">
                    {[
                      { label: "Reading", count: "2" },
                      { label: "Finished", count: "14" },
                      { label: "Want", count: "9" },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl border border-line bg-card px-3 py-2.5 text-center"
                      >
                        <p className="font-serif-display text-[17px] font-semibold tabular-nums text-ink-900">
                          {stat.count}
                        </p>
                        <p className="text-[11px] text-ink-400">{stat.label}</p>
                      </div>
                    ))}
                  </div>

                  {/* Currently Reading Card */}
                  <div className="mt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                      Currently Reading
                    </p>
                    <div
                      className="mt-2 rounded-3xl border border-line bg-card p-4"
                      style={{ boxShadow: "0 12px 28px -20px rgba(43,42,38,0.35)" }}
                    >
                      <div className="flex gap-3.5">
                        {/* Typographic book cover */}
                        <div className="flex h-[88px] w-[62px] shrink-0 flex-col justify-between rounded-xl bg-forest-700 p-2 text-cream-50 shadow-sm">
                          <span className="text-[8px] uppercase tracking-widest opacity-75">
                            Ishiguro
                          </span>
                          <span className="font-serif-display text-[11px] font-semibold leading-tight">
                            The Remains of the Day
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#eef2e8] px-2 py-0.5 text-[10.5px] font-medium text-forest-700 dark:bg-[#2c3830] dark:text-[#9db8a1]">
                            <Clock className="h-2.5 w-2.5" strokeWidth={2.2} />
                            24 min · 18 pages
                          </span>
                          <p className="font-serif-display mt-1.5 truncate text-[15px] font-semibold text-ink-900">
                            The Remains of the Day
                          </p>
                          <p className="truncate text-[12px] text-ink-600">Kazuo Ishiguro</p>

                          <div className="mt-3">
                            <div className="flex items-center justify-between text-[11px] tabular-nums text-ink-400">
                              <span>p. 174 of 256</span>
                              <span className="font-medium text-forest-700 dark:text-forest-500">
                                68%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-cream-200">
                              <div className="h-full w-[68%] rounded-full bg-forest-600" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Book stack preview */}
                  <div className="mt-3.5 rounded-3xl border border-line bg-card px-3.5 py-2.5">
                    <div className="flex items-center justify-between py-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="h-7 w-5 rounded bg-[#a96647]" aria-hidden />
                        <div>
                          <p className="text-[12.5px] font-medium text-ink-900">Piranesi</p>
                          <p className="text-[11px] text-ink-400">Susanna Clarke</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-cream-100 px-2 py-0.5 text-[10.5px] text-ink-600">
                        Want to Read
                      </span>
                    </div>
                    <div className="my-1 h-px bg-cream-200" />
                    <div className="flex items-center justify-between py-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="h-7 w-5 rounded bg-[#3d5f8f]" aria-hidden />
                        <div>
                          <p className="text-[12.5px] font-medium text-ink-900">Meditations</p>
                          <p className="text-[11px] text-ink-400">Marcus Aurelius</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-[#eef2e8] px-2 py-0.5 text-[10.5px] font-medium text-forest-700 dark:bg-[#2c3830] dark:text-[#9db8a1]">
                        EPUB
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-line bg-cream-100/60 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-forest-700 dark:text-forest-500">
                Built for quiet reading
              </p>
              <h2 className="font-serif-display mt-2 text-[30px] font-semibold leading-tight text-ink-900 sm:text-[36px]">
                Everything a reader needs, nothing that competes for your attention.
              </h2>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="rounded-3xl border border-line bg-card p-6"
                  style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.28)" }}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef2e8] text-forest-600 dark:bg-[#2c3830] dark:text-[#9db8a1]">
                    <Icon className="h-[19px] w-[19px]" strokeWidth={1.8} />
                  </span>
                  <h3 className="font-serif-display mt-4 text-[18px] font-semibold text-ink-900">
                    {title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-600">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works / Philosophy */}
        <section id="philosophy" className="border-t border-line py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-forest-700 dark:text-forest-500">
                How it works
              </p>
              <h2 className="font-serif-display mt-2 text-[30px] font-semibold leading-tight text-ink-900 sm:text-[36px]">
                Local by default. Synced only when you choose.
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {PRINCIPLES.map((item) => (
                <div
                  key={item.step}
                  className="rounded-3xl border border-line bg-card p-6"
                >
                  <span className="font-serif-display text-[14px] font-semibold text-forest-700 dark:text-forest-500">
                    {item.step}
                  </span>
                  <h3 className="font-serif-display mt-2 text-[19px] font-semibold text-ink-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-600">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
          <div
            className="rounded-[32px] border border-forest-600/20 bg-[#eef2e8] px-6 py-12 text-center dark:bg-[#242e27] sm:px-12 sm:py-16"
            style={{ boxShadow: "0 16px 40px -28px rgba(43,42,38,0.35)" }}
          >
            <h2 className="font-serif-display mx-auto max-w-xl text-[28px] font-semibold leading-tight text-ink-900 sm:text-[36px]">
              Start your ledger — no account required.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[15px] leading-relaxed text-ink-600">
              Open Bookkeeper right now to start shelving books on this device. You can always sign
              in later to back up and sync across devices.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/home"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-forest-600 px-6 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
              >
                Open Bookkeeper
                <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
              </Link>
              <Link
                href="/how-to-use"
                className="inline-flex h-12 items-center justify-center rounded-2xl border border-line bg-card px-6 text-[15px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
              >
                Read the guide
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-cream-100/50">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-10 sm:flex-row sm:items-center sm:px-8">
          <div>
            <p className="font-serif-display text-[17px] font-semibold text-ink-900">Bookkeeper</p>
            <p className="mt-0.5 text-[13px] text-ink-400">More books. A calmer mind.</p>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px] text-ink-600">
            <Link href="/home" className="transition-colors hover:text-ink-900">
              App
            </Link>
            <Link href="/how-to-use" className="transition-colors hover:text-ink-900">
              How to Use
            </Link>
            <Link href="/about" className="transition-colors hover:text-ink-900">
              About
            </Link>
            <Link href="/about/privacy" className="transition-colors hover:text-ink-900">
              Privacy
            </Link>
            <Link href="/about/version" className="transition-colors hover:text-ink-900">
              Version
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
