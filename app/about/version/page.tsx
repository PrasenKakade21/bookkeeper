import BackButton from "@/components/BackButton";

export default function VersionPage() {
  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/about" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Version
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <section
            aria-label="Version info"
            className="mt-6 rounded-3xl border border-line bg-card px-4 py-4"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            <p className="font-serif-display text-[16px] font-semibold text-ink-900">
              Bookkeeper 0.1.0
            </p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">
              Release notes and build details will live here.
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
