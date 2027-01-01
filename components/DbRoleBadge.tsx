"use client";

import { useBooks } from "@/store/books";

/**
 * Phase 1: quiet indicator for the multi-tab leg. The leader (the normal
 * case) and the pre-boot state show nothing; a follower gets a subtle pill
 * explaining the tab partnership. Memory mode is covered by DbErrorToast.
 */
export default function DbRoleBadge() {
  const { dbRole, ready } = useBooks();
  if (!ready || dbRole !== "follower") return null;

  return (
    <div className="pointer-events-none fixed bottom-20 left-4 z-40 md:bottom-4 md:left-64 lg:left-[17rem]">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card/95 px-3 py-1.5 text-[11px] font-medium text-ink-600 shadow-sm backdrop-blur">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-forest-700" />
        Connected via open tab
      </span>
    </div>
  );
}
