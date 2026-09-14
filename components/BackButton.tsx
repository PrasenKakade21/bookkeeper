"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

export default function BackButton({
  fallbackHref = "/library",
  className = "",
}: {
  fallbackHref?: string;
  className?: string;
}) {
  const router = useRouter();
  return (
    <button
      aria-label="Go back"
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) {
          router.back();
        } else {
          router.push(fallbackHref);
        }
      }}
      className={`flex h-10 w-10 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100 ${className}`}
    >
      <ChevronLeft className="h-5 w-5" strokeWidth={2} />
    </button>
  );
}
