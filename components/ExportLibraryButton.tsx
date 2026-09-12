"use client";

import { useState } from "react";
import { Check, Download } from "lucide-react";
import type { Book } from "@/data/books";

/**
 * Downloads the ledger as JSON. Fully client-side, no backend needed.
 */
export default function ExportLibraryButton({ books }: { books: Book[] }) {
  const [done, setDone] = useState(false);

  const exportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "bookkeeper",
      books: books.map((b) => ({
        title: b.title,
        author: b.author,
        status: b.status,
        totalPages: b.totalPages,
        currentPage: b.currentPage,
        addedAt: b.addedAt,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bookkeeper-library.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDone(true);
    window.setTimeout(() => setDone(false), 2200);
  };

  return (
    <button
      onClick={exportJson}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
        {done ? (
          <Check className="h-[18px] w-[18px] text-forest-600" strokeWidth={2.2} />
        ) : (
          <Download className="h-[18px] w-[18px]" strokeWidth={1.8} />
        )}
      </span>
      <span className="flex-1 text-[14px] font-medium text-ink-900">
        {done ? "Library exported" : "Export Library"}
      </span>
      <span className="text-[12px] tabular-nums text-ink-400">JSON</span>
    </button>
  );
}
