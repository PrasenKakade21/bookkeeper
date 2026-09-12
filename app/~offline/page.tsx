import Link from "next/link";

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh justify-center bg-cream-50">
      <div className="flex w-full max-w-[430px] flex-col items-center justify-center px-8 text-center sm:border-x sm:border-line">
        <p className="font-serif-display text-2xl italic text-ink-900">
          You’re offline
        </p>
        <p className="mt-3 text-[13px] leading-relaxed text-ink-600">
          The ledger lives on your device, so your books are safe. Reconnect to
          pick up where you left off.
        </p>
        <Link
          href="/"
          className="mt-6 rounded-full bg-ink-900 px-6 py-2.5 text-[13px] font-medium text-cream-50"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
