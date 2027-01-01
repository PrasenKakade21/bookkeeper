import type { Metadata } from "next";

/**
 * Offline fallback (Phase 6-era PWA wiring): the service worker precaches
 * this URL (`app/serwist/[path]/route.ts`) and serves it for any document
 * navigation that fails (`fallbacks` in `app/sw.ts`). It must stay a plain
 * static server component with no data dependencies so it always renders
 * — and precaches — even with no network and no on-device DB.
 */
export const metadata: Metadata = {
  title: "Offline — Bookkeeper",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream-50 px-6 sm:bg-cream-100 sm:py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-card px-6 py-8 text-center sm:p-8 sm:shadow-sm">
        <p className="font-serif text-[22px] text-ink-900">You&apos;re offline</p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-600">
          Bookkeeper couldn&apos;t reach this page. Your on-device library is
          safe — reconnect and try again.
        </p>
        <a
          href="/library"
          className="mt-5 flex h-12 w-full items-center justify-center rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
        >
          Try again
        </a>
      </div>
    </main>
  );
}
