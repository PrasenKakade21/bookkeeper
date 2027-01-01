import Link from "next/link";
import { BookOpenText } from "lucide-react";
import BottomNav from "@/components/BottomNav";

export default function BookNotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream-50 px-5 sm:px-8 md:pl-60 lg:pl-64">
      <div className="flex w-full max-w-md flex-col items-center justify-center gap-3 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cream-100 text-ink-400">
          <BookOpenText className="h-5 w-5" strokeWidth={1.7} />
        </span>
        <h1 className="font-serif-display text-[20px] font-semibold text-ink-900">
          This book isn&apos;t on your shelf
        </h1>
        <p className="text-[13.5px] leading-relaxed text-ink-600">
          The shelf mark you followed doesn&apos;t match anything in your ledger.
        </p>
        <Link
          href="/library"
          className="mt-2 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
        >
          Back to My Library
        </Link>
      </div>

      <BottomNav active="library" desktopOnly />
    </div>
  );
}
