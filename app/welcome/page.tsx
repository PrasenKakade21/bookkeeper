"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, BookOpenText, Lock, Timer } from "lucide-react";
import { isOnboardingDone } from "@/lib/onboarding";

const POINTS = [
  {
    icon: BookOpen,
    title: "Your shelf, your pace",
    body: "Want to read, reading, read — a quiet ledger of every book.",
  },
  {
    icon: Timer,
    title: "Sessions that count",
    body: "Log pages and minutes as you go; watch the habit build.",
  },
  {
    icon: Lock,
    title: "Private by default",
    body: "Your library lives on this device. The cloud is opt-in, never assumed.",
  },
];

/** First screen of first-run onboarding. Shown once, never again. */
export default function WelcomePage() {
  const router = useRouter();

  useEffect(() => {
    if (isOnboardingDone()) router.replace("/home");
  }, [router]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream-50 sm:bg-cream-100 sm:px-6 sm:py-12">
      <div className="flex min-h-dvh w-full max-w-lg flex-col px-6 pb-10 pt-14 sm:min-h-0 sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-sm">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#eef2e8] text-forest-600 dark:bg-[#2c3830] dark:text-[#9db8a1]">
          <BookOpenText className="h-7 w-7" strokeWidth={1.6} />
        </span>
        <h1 className="font-serif-display mt-5 text-center text-[28px] font-semibold leading-tight text-ink-900">
          Bookkeeper
        </h1>
        <p className="mt-2 text-center text-[14.5px] leading-relaxed text-ink-600">
          A calm personal book ledger.
          <br />A calmer mind, one book at a time.
        </p>

        <div className="mt-8 flex flex-col gap-3">
          {POINTS.map((p) => (
            <div
              key={p.title}
              className="flex items-start gap-3.5 rounded-3xl border border-line bg-card px-4 py-4 sm:bg-cream-50"
            >
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream-100 text-forest-600">
                <p.icon className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <div className="min-w-0">
                <p className="text-[14.5px] font-semibold text-ink-900">{p.title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink-600">{p.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <button
            onClick={() => router.push("/get-started")}
            className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 py-4 text-[15.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
          >
            Get started
            <ArrowRight className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
          <p className="mt-3 text-center text-[12.5px] text-ink-400">
            Takes ten seconds. No account required.
          </p>
        </div>
      </div>
    </div>
  );
}
