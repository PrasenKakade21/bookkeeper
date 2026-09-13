"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BookOpenText } from "lucide-react";
import { useBooks } from "@/store/books";
import { isOnboardingDone } from "@/lib/onboarding";

/** Routes that render without the onboarding check (the flow itself). */
const FLOW_PATHS = new Set(["/welcome", "/get-started", "/login"]);

function Splash({ label }: { label: string }) {
  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="flex w-full max-w-[430px] flex-col items-center justify-center gap-4 bg-cream-50 sm:border-x sm:border-line">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#eef2e8] text-forest-600 dark:bg-[#2c3830] dark:text-[#9db8a1]">
          <BookOpenText className="h-6 w-6" strokeWidth={1.7} />
        </span>
        <p className="font-serif-display text-[17px] font-semibold text-ink-900">
          Bookkeeper
        </p>
        <p className="text-[13px] text-ink-400" aria-live="polite">
          {label}
        </p>
      </div>
    </div>
  );
}

/**
 * First-run gate. Brand-new installs (empty on-device shelf, no onboarding
 * flag) are sent to /welcome once. Returning users — rows already in SQLite,
 * a migrated localStorage ledger, a prior choice, or an unavailable DB —
 * go straight to the app.
 */
export default function OnboardingGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ready, dbError, dataSource } = useBooks();

  const inFlow = FLOW_PATHS.has(pathname ?? "");
  const needsOnboarding =
    ready &&
    !dbError &&
    dataSource === "fresh" &&
    !isOnboardingDone();

  useEffect(() => {
    if (!inFlow && needsOnboarding) router.replace("/welcome");
  }, [inFlow, needsOnboarding, router]);

  if (inFlow) return <>{children}</>;
  if (!ready) return <Splash label="Opening your library…" />;
  if (needsOnboarding) return <Splash label="Opening your library…" />;
  return <>{children}</>;
}
