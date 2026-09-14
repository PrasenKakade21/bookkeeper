"use client";

/**
 * PDF reader built directly on pdfjs-dist (no wrapper).
 * Renders one page at a time on a canvas, fit to the container width,
 * with zoom, page jump, and persisted position. The worker loads from the
 * same-origin copy (`/pdf.worker.min.mjs`, see scripts/copy-pdf-worker.mjs)
 * so it keeps working offline once the service worker caches it.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import BackButton from "@/components/BackButton";
import ReaderLoading from "./ReaderLoading";

interface PdfReaderProps {
  src: string;
  title: string;
  initialPage: number | null;
  totalPages: number | null;
  dark: boolean;
  onPosition: (page: number) => void;
  onTotalPages?: (total: number) => void;
  // Live 0-100 progress for hosts that map it (e.g. a reading session).
  onProgress?: (percent: number) => void;
  // When set, the bottom-bar back button calls this (e.g. to confirm ending
  // a session) instead of navigating away directly.
  onBack?: () => void;
}

export default function PdfReader({
  src,
  title,
  initialPage,
  totalPages,
  dark,
  onPosition,
  onTotalPages,
  onProgress,
  onBack,
}: PdfReaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const runRef = useRef(0);
  const onPositionRef = useRef(onPosition);
  const onTotalPagesRef = useRef(onTotalPages);
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);
  useEffect(() => {
    onTotalPagesRef.current = onTotalPages;
  }, [onTotalPages]);

  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("Loading document…");
  const [firstRender, setFirstRender] = useState(false);
  const [page, setPage] = useState(initialPage && initialPage > 0 ? initialPage : 1);
  const [total, setTotal] = useState<number | null>(totalPages);
  const [zoom, setZoom] = useState(1);

  // What the UI shows and renders: the stored page clamped to the known total.
  const shownPage = total === null ? page : Math.min(Math.max(1, page), total);

  // Keep hosts (reading sessions) posted on live progress.
  useEffect(() => {
    if (total !== null && total > 0) {
      onProgressRef.current?.(Math.min(100, Math.round((shownPage / total) * 100)));
    }
  }, [shownPage, total]);

  useEffect(() => {
    const run = ++runRef.current;
    let cancelled = false;

    (async () => {
      setError(null);
      try {
        setStage("Loading document…");
        const pdfjs = await import("pdfjs-dist");
        if (cancelled || runRef.current !== run) return;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjs.getDocument({ url: src });
        const doc = await loadingTask.promise;
        if (cancelled || runRef.current !== run) {
          await loadingTask.destroy();
          return;
        }
        const numPages = doc.numPages;
        setTotal(numPages);
        onTotalPagesRef.current?.(numPages);

        const target = Math.min(Math.max(1, shownPage), numPages);
        if (target !== page) setPage(target);
        setStage(`Rendering page ${target}…`);

        const pdfPage = await doc.getPage(target);
        if (cancelled || runRef.current !== run) {
          await loadingTask.destroy();
          return;
        }

        const frameWidth = frameRef.current?.clientWidth ?? 600;
        // Subtract the frame padding so the page never overflows sideways.
        // Render at device pixels (fold the DPR into the scale) so text stays
        // crisp; the CSS size stays at layout pixels.
        const cssWidth = Math.max(200, frameWidth - 32);
        const base = pdfPage.getViewport({ scale: 1 });
        const dpr = Math.min(2.5, window.devicePixelRatio || 1);
        const scale = (cssWidth / base.width) * zoom * dpr;
        const viewport = pdfPage.getViewport({ scale });

        const canvas = canvasRef.current;
        if (!canvas) {
          await loadingTask.destroy();
          return;
        }
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${viewport.width / dpr}px`;
        canvas.style.height = `${viewport.height / dpr}px`;

        // pdfjs-dist v6 renders into the canvas element (context setup is ours
        // only to fail fast when canvas 2d is unavailable).
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas is not available.");
        await pdfPage.render({ canvas, viewport }).promise;
        if (cancelled || runRef.current !== run) {
          await loadingTask.destroy();
          return;
        }
        onPositionRef.current(target);
        setFirstRender(true);
        await loadingTask.destroy();
      } catch (err) {
        if (!cancelled && runRef.current === run) {
          setError(err instanceof Error ? err.message : "Could not render this page.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Re-render when the shown page/zoom/src change. Position save rides along.
    // `page` is listed for the out-of-range clamp comparison below.
  }, [src, shownPage, page, zoom]);

  const goTo = useCallback(
    (next: number) => {
      if (total === null) setPage(Math.max(1, next));
      else setPage(Math.min(Math.max(1, next), total));
    },
    [total],
  );

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-center text-sm text-ink-600">
        Could not open this PDF: {error}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={frameRef} className="relative flex flex-1 justify-center overflow-auto px-4 py-4">
        <canvas
          ref={canvasRef}
          className={`h-fit rounded-md shadow-md ${firstRender ? "" : "invisible"}`}
          style={{ backgroundColor: dark ? "#26231d" : "#fffdf8" }}
        />
        {!firstRender && (
          <div className="absolute inset-0 bg-card">
            <ReaderLoading message={stage} />
          </div>
        )}
      </div>

      <div className="h-1 w-full bg-cream-200 dark:bg-cream-300/20">
        <div
          className="h-full bg-forest-600 transition-[width]"
          style={{ width: total ? `${Math.round((shownPage / total) * 100)}%` : "0%" }}
        />
      </div>

      {/* Slim bottom controls: back, title, page jump, zoom. */}
      <div className="flex items-center gap-1.5 border-t border-line px-2 py-1.5">
        {onBack ? (
          <button
            type="button"
            aria-label="Go back"
            onClick={onBack}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100 [&_svg]:h-4 [&_svg]:w-4"
          >
            <ChevronLeft strokeWidth={2} />
          </button>
        ) : (
          <BackButton fallbackHref="/library" className="h-8 w-8 shrink-0 [&_svg]:h-4 [&_svg]:w-4" />
        )}
        <p className="min-w-0 flex-1 truncate px-1 text-xs text-ink-600">{title}</p>
        <button
          type="button"
          aria-label="Previous page"
          onClick={() => goTo(shownPage - 1)}
          disabled={shownPage <= 1}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        </button>
        <div className="flex shrink-0 items-center gap-1 text-xs text-ink-900">
          <input
            aria-label="Page number"
            inputMode="numeric"
            value={shownPage}
            onChange={(e) => {
              const next = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(next)) goTo(next);
            }}
            className="w-10 rounded-md border border-line bg-card px-1 py-1 text-center text-xs text-ink-900"
          />
          <span className="text-ink-600">/ {total ?? "…"}</span>
        </div>
        <button
          type="button"
          aria-label="Next page"
          onClick={() => goTo(shownPage + 1)}
          disabled={total !== null && shownPage >= total}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100 disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <Minus className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1)))}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
