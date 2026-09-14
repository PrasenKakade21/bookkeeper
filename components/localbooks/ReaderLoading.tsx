"use client";

/**
 * Shared "something is happening" indicator for local books: a spinner, the
 * current stage message, and an indeterminate sliding bar. Used while
 * opening EPUBs/PDFs and while importing files.
 */

import { LoaderCircle } from "lucide-react";

export default function ReaderLoading({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center"
    >
      <LoaderCircle className="h-8 w-8 animate-spin text-forest-600" strokeWidth={2} />
      <p className="text-sm text-ink-600">{message}</p>
      <div className="h-1 w-48 overflow-hidden rounded-full bg-cream-200 dark:bg-cream-300/20">
        <div className="localbook-loading-bar h-full w-2/5 rounded-full bg-forest-600" />
      </div>
    </div>
  );
}
