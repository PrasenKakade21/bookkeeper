"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpenText, LoaderCircle } from "lucide-react";
import BackButton from "@/components/BackButton";
import { signIn, signUp } from "@/lib/auth-client";
import { markOnboardingDone } from "@/lib/onboarding";

const inputCls =
  "w-full rounded-2xl border border-line bg-card px-4 py-3 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-forest-500";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-cream-50 sm:bg-cream-100 sm:px-6 sm:py-12">
          <div className="w-full max-w-md px-5 py-10 sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-sm">
            <p className="py-10 text-center text-[13px] text-ink-400">Loading…</p>
          </div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Where to land after auth: "/home" from onboarding, "/profile" from settings.
  const rawNext = searchParams.get("next");
  const next =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/home";
  const backFallback = next === "/home" ? "/get-started" : next;
  const [mode, setMode] = useState<"in" | "up">(
    searchParams.get("mode") === "up" ? "up" : "in",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitEmail = async () => {
    if (busy || !email.trim() || password.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "up") {
        const res = await signUp.email({
          name: name.trim() || email.trim().split("@")[0],
          email: email.trim(),
          password,
        });
        if (res.error) throw new Error(res.error.message ?? "Could not create your account.");
      } else {
        const res = await signIn.email({ email: email.trim(), password });
        if (res.error) throw new Error(res.error.message ?? "Could not sign you in.");
      }
      // Any successful sign-in/up finishes first-run onboarding for good.
      markOnboardingDone();
      router.push(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await signIn.social({
        provider: "google",
        callbackURL: next,
      });
      if (res?.error) throw new Error(res.error.message ?? "Google sign-in failed.");
      // Success redirects to Google; we stay busy until navigation.
    } catch (e) {
      setError(e instanceof Error ? e.message : "Google sign-in failed.");
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream-50 sm:bg-cream-100 sm:px-6 sm:py-12">
      <div className="relative w-full max-w-md sm:rounded-3xl sm:border sm:border-line sm:bg-card sm:p-8 sm:shadow-sm">
        <main className="px-5 pb-10 pt-6 sm:p-0">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref={backFallback} />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              {mode === "in" ? "Welcome back" : "Create account"}
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <div className="mt-6 rounded-3xl border border-line bg-card p-5 text-center sm:bg-cream-50">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eef2e8] text-forest-600 dark:bg-[#2c3830] dark:text-[#9db8a1]">
              <BookOpenText className="h-5 w-5" strokeWidth={1.7} />
            </span>
            <p className="font-serif-display mt-3 text-[17px] font-semibold text-ink-900">
              Sync your library
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
              Sign in to back up your ledger to the cloud and keep it in sync
              across devices. Your books always live on-device first.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-line bg-card p-1.5 sm:bg-cream-50">
            {(["in", "up"] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={`h-10 rounded-xl text-[13.5px] font-medium transition-colors ${
                  mode === m ? "bg-forest-600 text-cream-50" : "text-ink-600 hover:bg-cream-100"
                }`}
              >
                {m === "in" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {mode === "up" ? (
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-900">Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="What should we call you?"
                  autoComplete="name"
                  className={inputCls}
                />
              </label>
            ) : null}
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-900">Email</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                inputMode="email"
                autoComplete="email"
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-900">Password</span>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "up" ? "8+ characters" : "Your password"}
                type="password"
                autoComplete={mode === "up" ? "new-password" : "current-password"}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submitEmail();
                }}
                className={inputCls}
              />
            </label>

            {error ? (
              <p className="text-[13px] leading-relaxed text-[#9a5b5b] dark:text-[#d69f9f]" role="alert">
                {error}
              </p>
            ) : null}

            <button
              onClick={() => void submitEmail()}
              disabled={busy || !email.trim() || password.length === 0}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} /> : null}
              {mode === "in" ? "Sign in" : "Create account"}
            </button>

            <div className="flex items-center gap-3 text-[12px] text-ink-400">
              <span className="h-px flex-1 bg-cream-200" aria-hidden />
              or
              <span className="h-px flex-1 bg-cream-200" aria-hidden />
            </div>

            <button
              onClick={() => void continueWithGoogle()}
              disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-card text-[14px] font-medium text-ink-900 transition-colors hover:bg-cream-100 disabled:opacity-40"
            >
              <span aria-hidden className="text-[16px] font-semibold">
                G
              </span>
              Continue with Google
            </button>
          </div>

          <p className="mt-5 text-center text-[12.5px] text-ink-400">
            No account yet?{" "}
            <Link href="/library" className="font-medium text-forest-600 hover:text-forest-700">
              Keep reading offline
            </Link>{" "}
            — sync can wait.
          </p>
        </main>
      </div>
    </div>
  );
}
