"use client";

/**
 * Plain-text reader. No library needed: paragraphs render as normal DOM in
 * a scrollable pane, and progress is the scroll fraction. Position saves as
 * a 0-1 fraction string, resuming by restoring the scroll offset.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import BackButton from "@/components/BackButton";
import ReaderLoading from "./ReaderLoading";

interface TxtReaderProps {
  src: string;
  title: string;
  /** Saved 0-1 fraction string, or null to start from the top. */
  initialFraction: string | null;
  dark: boolean;
  onPosition: (fraction: string) => void;
  // Live 0-100 progress for hosts that map it (e.g. a reading session).
  onProgress?: (percent: number) => void;
  // When set, the bottom-bar back button calls this (e.g. to confirm ending
  // a session) instead of navigating away directly.
  onBack?: () => void;
}

const SERIF = "Georgia, 'Times New Roman', serif";

function parseFraction(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}

/** Group consecutive non-empty lines into paragraphs. */
function toParagraphs(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim()) current.push(line.trim());
    else if (current.length > 0) {
      out.push(current.join(" "));
      current = [];
    }
  }
  if (current.length > 0) out.push(current.join(" "));
  return out;
}

export default function TxtReader({
  src,
  title,
  initialFraction,
  onPosition,
  onProgress,
  onBack,
}: TxtReaderProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef(0);
  const onPositionRef = useRef(onPosition);
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  const [paragraphs, setParagraphs] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [percent, setPercent] = useState(0);
  const [fontSize, setFontSize] = useState(17);

  // Load the text once per file.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const text = await (await fetch(src)).text();
        if (cancelled) return;
        setParagraphs(toParagraphs(text));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not open this book.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Restore the saved scroll offset once the text renders.
  useEffect(() => {
    if (!paragraphs) return;
    const startAt = parseFraction(initialFraction);
    if (startAt == null || startAt <= 0) return;
    const frame = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      const max = el.scrollHeight - el.clientHeight;
      if (max > 0) el.scrollTop = startAt * max;
    });
    return () => cancelAnimationFrame(frame);
    // One restore per file load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paragraphs]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const reportScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const frac = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
    onPositionRef.current(frac.toFixed(4));
    const pct = Math.round(frac * 100);
    setPercent(pct);
    onProgressRef.current?.(pct);
  }, []);

  const onScroll = useCallback(() => {
    // Coalesce rapid scroll events onto one frame.
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(reportScroll);
  }, [reportScroll]);

  // Scroll-mode text uses theme-aware Tailwind classes directly, so the
  // dark prop (kept for contract parity with the paginated readers) is
  // intentionally unused here.

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-center text-sm text-ink-600">
        Could not open this book: {error}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Text. Same full-size slot as the paginated readers so the page
          chain stays uniform; the loading card overlays it until ready. */}
      <div className="relative min-h-0 flex-1">
        {paragraphs ? (
          <div ref={scrollRef} onScroll={onScroll} className="absolute inset-0 overflow-y-auto px-6 py-5">
            {paragraphs.map((para, i) => (
              <p
                key={i}
                style={{ fontFamily: SERIF, fontSize, lineHeight: 1.7 }}
                className="mb-4 text-ink-900"
              >
                {para}
              </p>
            ))}
          </div>
        ) : (
          <div className="absolute inset-0 bg-card">
            <ReaderLoading message="Opening page…" />
          </div>
        )}
      </div>

      {/* Progress hairline */}
      <div className="h-1 w-full bg-cream-200 dark:bg-cream-300/20">
        <div className="h-full bg-forest-600 transition-[width]" style={{ width: `${percent}%` }} />
      </div>

      {/* Slim bottom controls: back, title, text size. Scrolling is the
          navigation — no chapters, no page-turn zones. */}
      <div className="flex items-center gap-1.5 border-t border-line px-2 py-1.5">
        {onBack ? (
          <button
            type="button"
            aria-label="Go back"
            onClick={onBack}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100 [&_svg]:h-4 [&_svg]:w-4"
          >
            <ChevronLeft strokeWidth={2} />
          </button>
        ) : (
          <BackButton fallbackHref="/library" className="h-8 w-8 [&_svg]:h-4 [&_svg]:w-4" />
        )}
        <p className="min-w-0 flex-1 truncate px-1 text-xs text-ink-600">{title}</p>
        <button
          type="button"
          aria-label="Smaller text"
          onClick={() => setFontSize((s) => Math.min(24, Math.max(13, s - 1)))}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <Minus className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label="Larger text"
          onClick={() => setFontSize((s) => Math.min(24, Math.max(13, s + 1)))}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
