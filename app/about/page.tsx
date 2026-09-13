import Link from "next/link";
import { ChevronRight, FileText, Tag } from "lucide-react";
import BackButton from "@/components/BackButton";

const LINKS = [
  {
    href: "/about/privacy",
    icon: FileText,
    title: "Privacy Policy",
    hint: "How your data is handled",
  },
  {
    href: "/about/version",
    icon: Tag,
    title: "Version",
    hint: "0.1.0",
  },
];

export default function AboutPage() {
  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/profile" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              About
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <section
            aria-label="About Bookkeeper"
            className="mt-6 rounded-3xl border border-line bg-card px-4 py-4"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            <p className="text-[13.5px] leading-relaxed text-ink-600">
              Bookkeeper is a calm personal book ledger. It keeps track of what
              you have read, what you are reading, and what you want to read —
              along with who is borrowing what — without noise, feeds, or
              pressure. Your library lives on your device first, and syncs
              privately to the cloud only when you sign in.
            </p>
            <p className="mt-3 text-[13.5px] leading-relaxed text-ink-600">
              Book covers and details are provided by Open Library. Made for
              readers, one book at a time.
            </p>
          </section>

          <nav
            aria-label="About options"
            className="mt-4 divide-y divide-cream-200 rounded-3xl border border-line bg-card"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                  <l.icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </span>
                <span className="flex-1 text-[14px] font-medium text-ink-900">{l.title}</span>
                <span className="text-[12px] tabular-nums text-ink-400">{l.hint}</span>
                <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
              </Link>
            ))}
          </nav>

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            More books. A calmer mind.
          </p>
        </main>
      </div>
    </div>
  );
}
