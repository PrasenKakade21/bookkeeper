import BackButton from "@/components/BackButton";
import BottomNav from "@/components/BottomNav";

const NOTES = [
  {
    title: "Reading sessions take centre stage",
    body: "Timed sessions with live progress, end-of-session page and minute capture, and a full history per book — plus a guided walkthrough in How to Use.",
  },
  {
    title: "A proper How to Use guide",
    body: "Tabbed, bite-size guides for adding books, shelving, sessions, lending and sync — with miniature replicas of the real buttons and cards.",
  },
  {
    title: "Privacy policy",
    body: "An honest, plain-language policy under About: what is stored, where it lives, who else sees it, and how deletion works.",
  },
  {
    title: "Reading + ownership, tracked separately",
    body: "Every book now has a reading status and an ownership state, with lending notes (who, when, return-by) shown at a glance in the library.",
  },
  {
    title: "Dark mode and accents",
    body: "A warm dark theme plus five accent colours — forest, terracotta, ocean, plum and amber — from Profile → Settings.",
  },
  {
    title: "Library views and offline covers",
    body: "List, grid and cover-wall views, combined reading/ownership filters, and covers cached on-device so the shelf works offline.",
  },
];

export default function VersionPage() {
  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/about" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Version
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <section
            aria-label="Current version"
            className="mt-6 rounded-3xl border border-line bg-card px-4 py-4"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            <p className="font-serif-display text-[16px] font-semibold text-ink-900">
              Bookkeeper 0.6.0
            </p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">
              Offline-first and private by default — your library lives on your device and syncs
              to the cloud only when you sign in.
            </p>
          </section>

          <section aria-label="Release notes" className="mt-4 flex flex-col gap-3">
            <h2 className="font-serif-display mt-2 px-1 text-[16px] font-semibold text-ink-900">
              What&apos;s new in 0.6.0
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {NOTES.map((n, i) => (
                <article
                  key={n.title}
                  aria-label={n.title}
                  className="rounded-3xl border border-line bg-card px-4 py-4 sm:px-5 sm:py-5"
                  style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
                >
                  <h3 className="text-[14px] font-semibold text-ink-900">
                    <span className="mr-2 tabular-nums text-ink-400">{i + 1}.</span>
                    {n.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-600">{n.body}</p>
                </article>
              ))}
            </div>
          </section>

          <p className="font-serif-display mt-6 text-center text-[13px] italic text-ink-400">
            More books. A calmer mind.
          </p>
      </main>
      <BottomNav desktopOnly />
    </div>
  );
}
