"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Leaf, Plus } from "lucide-react";

export default function Greeting({ name = "Prasen" }: { name?: string }) {
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 5) return "Good night";
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }, []);

  return (
    <header className="flex items-start justify-between gap-3">
      <div>
        <h1 className="font-serif-display flex items-center gap-1.5 text-[26px] font-semibold leading-tight text-ink-900">
          {greeting}
          <Leaf className="h-4 w-4 text-forest-500" strokeWidth={1.8} />
        </h1>
        <p className="mt-0.5 text-[13px] text-ink-600">
          A calmer mind, one book at a time{name ? `, ${name}.` : "."}
        </p>
      </div>
      <Link
        href="/add"
        aria-label="Add a book"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-600 text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
        style={{ boxShadow: "0 8px 20px -10px rgba(55,78,59,0.6)" }}
      >
        <Plus className="h-5 w-5" strokeWidth={2.2} />
      </Link>
    </header>
  );
}
