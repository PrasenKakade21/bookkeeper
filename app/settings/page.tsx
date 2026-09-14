"use client";

import { Check, Moon } from "lucide-react";
import BackButton from "@/components/BackButton";
import DeleteAccountSection from "@/components/DeleteAccountSection";
import { useTheme } from "@/components/ThemeProvider";
import { ACCENTS } from "@/lib/theme";

export default function SettingsPage() {
  const { mode, accent, setMode, setAccent } = useTheme();
  const dark = mode === "dark";

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/profile" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Settings
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <section
            aria-labelledby="appearance"
            className="mt-6 rounded-3xl border border-line bg-card px-4 py-4"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            <h2 id="appearance" className="font-serif-display text-[16px] font-semibold text-ink-900">
              Appearance
            </h2>

            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                <Moon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <span className="flex-1">
                <span className="block text-[14px] font-medium text-ink-900">Dark mode</span>
                <span className="block text-[12px] text-ink-400">
                  Easy on the eyes after lights-out
                </span>
              </span>
              <button
                role="switch"
                aria-checked={dark}
                aria-label="Dark mode"
                onClick={() => setMode(dark ? "light" : "dark")}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  dark ? "bg-forest-600" : "bg-cream-200"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute top-0.5 h-6 w-6 rounded-full bg-card transition-all ${
                    dark ? "left-[22px]" : "left-0.5"
                  }`}
                  style={{ boxShadow: "0 1px 4px rgba(43,42,38,0.35)" }}
                />
              </button>
            </div>

            <div className="mt-4 border-t border-cream-200 pt-4">
              <p className="text-[14px] font-medium text-ink-900">Accent color</p>
              <p className="mt-0.5 text-[12px] text-ink-400">
                Buttons, charts and highlights across the app
              </p>
              <div className="mt-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label="Accent color">
                {ACCENTS.map((a) => {
                  const active = accent === a.id;
                  return (
                    <button
                      key={a.id}
                      role="radio"
                      aria-checked={active}
                      title={a.name}
                      onClick={() => setAccent(a.id)}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span
                        aria-hidden
                        className={`flex h-11 w-11 items-center justify-center rounded-full transition-transform ${
                          active ? "scale-105" : "hover:scale-105"
                        }`}
                        style={{
                          backgroundColor: a.swatch,
                          boxShadow: active
                            ? `0 0 0 2px var(--color-card), 0 0 0 4px ${a.swatch}`
                            : "0 4px 12px -4px rgba(43,42,38,0.4)",
                        }}
                      >
                        {active ? (
                          <Check className="h-5 w-5 text-cream-50" strokeWidth={2.4} />
                        ) : null}
                      </span>
                      <span
                        className={`text-[11px] ${active ? "font-semibold text-ink-900" : "text-ink-400"}`}
                      >
                        {a.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <DeleteAccountSection />

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            Make it yours.
          </p>
        </main>
      </div>
    </div>
  );
}
