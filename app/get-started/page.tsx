"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Mail, Smartphone } from "lucide-react";
import BackButton from "@/components/BackButton";
import { signIn } from "@/lib/auth-client";
import { isOnboardingDone, markOnboardingDone } from "@/lib/onboarding";

/**
 * Second (and last) onboarding screen: every path, no extra taps.
 * Google one-tap first (highest conversion), email second, offline last.
 */
export default function GetStartedPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOnboardingDone()) router.replace("/home");
  }, [router]);

  const continueOffline = () => {
    if (busy) return;
    markOnboardingDone();
    router.push("/home");
  };

  const continueWithGoogle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // The choice is made — record it before leaving for Google so the
      // OAuth round-trip lands straight in the app, never back here.
      markOnboardingDone();
      const res = await signIn.social({ provider: "google", callbackURL: "/home" });
      if (res?.error) throw new Error(res.error.message ?? "Google sign-in failed.");
      // Success redirects to Google; we stay busy until navigation.
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google sign-in failed.");
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream-50 sm:bg-cream-100 sm:px-6 sm:py-12">
      <div className="flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-6 sm:min-h-0 sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-sm">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/welcome" />
          <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
            Keep it where?
          </h1>
          <span className="w-10" aria-hidden />
        </div>
        <p className="mt-2 text-center text-[13.5px] leading-relaxed text-ink-600">
          Either way your books live on this device first.
          <br />
          You can change your mind later in Profile.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            onClick={() => void continueWithGoogle()}
            disabled={busy}
            className="flex h-13 w-full items-center justify-center gap-2.5 rounded-2xl bg-forest-600 py-4 text-[15.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <LoaderCircle className="h-4.5 w-4.5 animate-spin" strokeWidth={2} />
            ) : (
              <span aria-hidden className="text-[17px] font-semibold">
                G
              </span>
            )}
            Continue with Google
          </button>

          <Link
            href="/login?mode=up"
            aria-disabled={busy}
            onClick={(e) => {
              if (busy) e.preventDefault();
            }}
            className="flex h-13 w-full items-center justify-center gap-2.5 rounded-2xl border border-forest-600 py-4 text-[15.5px] font-medium text-forest-700 transition-colors hover:bg-[#eef2e8] aria-disabled:pointer-events-none aria-disabled:opacity-60 dark:hover:bg-[#242e27]"
          >
            <Mail className="h-4.5 w-4.5" strokeWidth={1.9} />
            Create account with email
          </Link>

          {error ? (
            <p className="text-center text-[13px] leading-relaxed text-[#9a5b5b] dark:text-[#d69f9f]" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex items-center gap-3 text-[12px] text-ink-400">
            <span className="h-px flex-1 bg-cream-200" aria-hidden />
            or stay private
            <span className="h-px flex-1 bg-cream-200" aria-hidden />
          </div>

          <button
            onClick={continueOffline}
            disabled={busy}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-medium text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900 disabled:opacity-40"
          >
            <Smartphone className="h-4 w-4" strokeWidth={1.9} />
            Just use it offline on this device
          </button>
        </div>

        <p className="mt-auto pt-8 text-center text-[12.5px] text-ink-400">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-forest-600 hover:text-forest-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
