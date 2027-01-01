"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { markOnboardingDone } from "@/lib/onboarding";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const next =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/home";
  const queryError = searchParams.get("error");
  const [error, setError] = useState<string | null>(null);
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const hash = window.location.hash.replace(/^#/, "");
    const hashParams = new URLSearchParams(hash);
    const token = hashParams.get("token");
    const refreshToken = hashParams.get("refresh_token");
    const hashError =
      hashParams.get("error_description") || hashParams.get("error") || queryError;

    // Immediately strip tokens from the URL bar and browser history.
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );

    let cancelled = false;
    void (async () => {
      if (!token) {
        if (!cancelled) {
          setError(hashError || "Could not complete Google sign-in — missing session token.");
        }
        return;
      }
      try {
        const res = await fetch("/api/auth/oauth/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            token,
            refreshToken: refreshToken || undefined,
          }),
        });
        if (!res.ok) {
          let message = "Could not complete sign-in. Please try again.";
          try {
            const body = (await res.json()) as { error?: unknown };
            if (typeof body.error === "string" && body.error.trim()) {
              message = body.error;
            }
          } catch {
            // Fall through to default message.
          }
          if (!cancelled) setError(message);
          return;
        }
        await authClient.getSession({ force: true });
        markOnboardingDone();
        if (!cancelled) router.replace(next);
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "Could not complete sign-in. Please try again.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [next, queryError, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream-50 sm:bg-cream-100 sm:px-6 sm:py-12">
      <div className="flex w-full max-w-md items-center justify-center px-5 py-10 sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-sm">
        {error ? (
          <div
            className="w-full rounded-3xl border border-line bg-card p-6 text-center sm:border-0 sm:bg-transparent sm:p-0"
            role="alert"
          >
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#faf0ee] text-[#8a3d3d] dark:bg-[#3a3232] dark:text-[#e0a8a8]">
              <TriangleAlert className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <h1 className="font-serif-display mt-3 text-[18px] font-semibold text-ink-900">
              Sign-in didn&apos;t finish
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">{error}</p>
            <Link
              href="/login"
              className="mt-5 flex h-11 w-full items-center justify-center rounded-2xl bg-forest-600 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <LoaderCircle className="h-6 w-6 animate-spin text-forest-600" strokeWidth={2} />
            <p className="text-[14px] font-medium text-ink-900">Signing you in…</p>
            <p className="text-[12.5px] text-ink-400">Finishing up with Google</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-cream-50 sm:bg-cream-100 sm:px-6 sm:py-12">
          <div className="flex w-full max-w-md items-center justify-center px-5 py-10 sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-sm">
            <p className="flex items-center gap-2 text-[13.5px] text-ink-400">
              <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
              Signing you in…
            </p>
          </div>
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
