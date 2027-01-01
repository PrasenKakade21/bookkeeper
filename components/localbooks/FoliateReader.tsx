"use client";

/**
 * Reflowable ebook reader (EPUB, Kindle MOBI/AZW/AZW3, and FB2) driven by foliate-js.
 *
 * Uses the library's View custom element (driven imperatively — created via
 * document.createElement, never JSX) with the book pre-parsed by makeBook so
 * the TOC is available before opening. makeBook takes a File directly,
 * so there is no URL-string type-detection trap: bytes are fetched from the
 * blob URL and wrapped in a File with a real filename.
 *
 * Position is the book-level 0-1 fraction from the view's "relocate" event,
 * saved as a fixed-precision string (legacy EPUB CFIs are also accepted on
 * initial open for smooth migration). Progress maps straight onto the End
 * Session dialog's percent mode.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, List, Minus, Plus, X } from "lucide-react";
import type {
  FoliateBook,
  FoliateRelocateDetail,
  FoliateTocItem,
  View as FoliateView,
} from "foliate-js/view.js";
import BackButton from "@/components/BackButton";
import ReaderLoading from "./ReaderLoading";

export interface LocalTocEntry {
  label: string;
  href: string;
}

export interface TocNode {
  label: string;
  href: string;
  children: TocNode[];
}

interface ChapterTreeProps {
  nodes: TocNode[];
  depth: number;
  currentHref: string | null;
  expanded: Set<string>;
  onToggle: (href: string) => void;
  onSelect: (href: string) => void;
}

export function ChapterTree({ nodes, depth, currentHref, expanded, onToggle, onSelect }: ChapterTreeProps) {
  return (
    <ul className="flex flex-col">
      {nodes.map((node) => {
        const hasKids = node.children.length > 0;
        const isOpen = expanded.has(node.href);
        const active = node.href === currentHref;
        return (
          <li key={node.href}>
            <div
              className={`flex items-center gap-1 rounded-lg ${
                active ? "bg-cream-100 dark:bg-cream-300/10" : ""
              }`}
              style={{ paddingLeft: depth * 16 }}
            >
              {hasKids ? (
                <button
                  type="button"
                  aria-label={isOpen ? `Collapse ${node.label}` : `Expand ${node.label}`}
                  aria-expanded={isOpen}
                  onClick={() => onToggle(node.href)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900"
                >
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <ChevronRight className="h-4 w-4" strokeWidth={2} />
                  )}
                </button>
              ) : (
                <span className="w-8 shrink-0" aria-hidden="true" />
              )}
              <button
                type="button"
                onClick={() => onSelect(node.href)}
                className={`min-w-0 flex-1 truncate px-2 py-2 text-left text-sm transition-colors hover:text-ink-900 ${
                  active ? "font-semibold text-ink-900" : "text-ink-600"
                }`}
              >
                {node.label}
              </button>
            </div>
            {hasKids && isOpen && (
              <ChapterTree
                nodes={node.children}
                depth={depth + 1}
                currentHref={currentHref}
                expanded={expanded}
                onToggle={onToggle}
                onSelect={onSelect}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface FoliateReaderProps {
  src: string;
  title: string;
  /** Original filename (used by foliate-js container sniffing for EPUB/FB2/MOBI). */
  fileName?: string;
  /** Saved 0-1 fraction string (or legacy EPUB CFI), or null to start from the top. */
  initialFraction: string | null;
  dark: boolean;
  onPosition: (fraction: string) => void;
  onToc?: (toc: LocalTocEntry[]) => void;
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

function textOf(value: unknown): string {
  return typeof value === "string" && value.trim() ? value.trim() : "Untitled";
}

function hrefOf(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function buildToc(items: FoliateTocItem[] | undefined): TocNode[] {
  if (!items) return [];
  const out: TocNode[] = [];
  for (const item of items) {
    const href = hrefOf(item.href);
    if (!href) continue;
    out.push({ label: textOf(item.label), href, children: buildToc(item.subitems) });
  }
  return out;
}

function flattenToc(nodes: TocNode[]): LocalTocEntry[] {
  const out: LocalTocEntry[] = [];
  for (const node of nodes) {
    out.push({ label: node.label, href: node.href });
    out.push(...flattenToc(node.children));
  }
  return out;
}

function collectHrefs(nodes: TocNode[], into: Set<string>): void {
  for (const node of nodes) {
    if (node.children.length > 0) {
      into.add(node.href);
      collectHrefs(node.children, into);
    }
  }
}

function baseName(href: string): string {
  const hash = href.indexOf("#");
  const clean = hash >= 0 ? href.slice(0, hash) : href;
  const slash = clean.lastIndexOf("/");
  return slash >= 0 ? clean.slice(slash + 1) : clean;
}

export default function FoliateReader({
  src,
  title,
  fileName,
  initialFraction,
  dark,
  onPosition,
  onToc,
  onProgress,
  onBack,
}: FoliateReaderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<FoliateView | null>(null);
  const bookRef = useRef<FoliateBook | null>(null);
  const hrefMapRef = useRef<Map<string, string>>(new Map());
  // First-visible fraction, captured before a font-size change so the
  // reflowed page re-opens at the same spot instead of jumping randomly.
  const anchorRef = useRef<number | null>(null);
  const onPositionRef = useRef(onPosition);
  const onTocRef = useRef(onToc);
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);
  useEffect(() => {
    onTocRef.current = onToc;
  }, [onToc]);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("Starting reader…");
  const [currentHref, setCurrentHref] = useState<string | null>(null);
  const [percent, setPercent] = useState(0);
  const [toc, setToc] = useState<TocNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [tocOpen, setTocOpen] = useState(false);
  const [fontSize, setFontSize] = useState(17);

  // Build book + view once per file.
  useEffect(() => {
    let cancelled = false;
    let timedOut = false;
    let view: FoliateView | null = null;
    let book: FoliateBook | null = null;
    let el: HTMLElement | null = null;
    let watchdog: ReturnType<typeof setTimeout> | null = null;

    const onRelocate = (e: Event) => {
      const detail = (e as CustomEvent).detail as FoliateRelocateDetail;
      const frac = typeof detail.fraction === "number" ? detail.fraction : NaN;
      if (Number.isFinite(frac)) {
        const clamped = Math.min(1, Math.max(0, frac));
        onPositionRef.current(clamped.toFixed(4));
        const pct = Math.round(clamped * 100);
        setPercent(pct);
        onProgressRef.current?.(pct);
      }
      const rawHref =
        detail.tocItem && typeof detail.tocItem.href === "string" ? detail.tocItem.href : null;
      if (rawHref) {
        const map = hrefMapRef.current;
        setCurrentHref(map.get(rawHref) ?? map.get(baseName(rawHref)) ?? null);
      }
    };

    (async () => {
      try {
        setStage("Starting reader…");
        const { makeBook } = await import("foliate-js/view.js");
        if (cancelled) return;
        setStage("Unpacking book…");
        const blob = await (await fetch(src)).blob();
        if (cancelled) return;
        // Wrap in a File with a real filename so foliate-js ZIP sniffers
        // (`isCBZ`/`isFBZ`) never see `file.name === undefined` on EPUBs.
        const file = new File([blob], fileName || "book.epub", {
          type: blob.type || "application/epub+zip",
        });
        // Parse once up front: the TOC is needed for the chapter tree, and
        // the same book object opens the view (no double parse).
        book = await makeBook(file);
        bookRef.current = book;

        setStage("Finding chapters…");
        const tree = buildToc(book.toc);
        setToc(tree);
        const open = new Set<string>();
        collectHrefs(tree, open);
        setExpanded(open);
        onTocRef.current?.(flattenToc(tree));
        const map = new Map<string, string>();
        const indexHrefs = (nodes: TocNode[]) => {
          for (const node of nodes) {
            map.set(node.href, node.href);
            const base = baseName(node.href);
            if (base && base !== node.href && !map.has(base)) map.set(base, node.href);
            indexHrefs(node.children);
          }
        };
        indexHrefs(tree);
        hrefMapRef.current = map;

        const host = containerRef.current;
        if (!host) throw new Error("Reader container is missing.");
        el = document.createElement("foliate-view");
        el.style.width = "100%";
        el.style.height = "100%";
        host.appendChild(el);
        view = el as unknown as FoliateView;
        viewRef.current = view;
        view.addEventListener("relocate", onRelocate);

        setStage("Opening page…");
        // Never hang silently on "Opening page…": fail loudly instead.
        watchdog = setTimeout(() => {
          if (cancelled) return;
          timedOut = true;
          setError("The book took too long to open. Please try again.");
        }, 25000);

        await view.open(book);
        if (cancelled || timedOut) return;
        const startAt = parseFraction(initialFraction);
        const lastLocation =
          startAt != null
            ? { fraction: startAt }
            : initialFraction?.startsWith("epubcfi(")
              ? initialFraction
              : undefined;
        view.init({ lastLocation });
        if (cancelled || timedOut) return;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not open this book.");
        }
      } finally {
        if (watchdog) clearTimeout(watchdog);
        watchdog = null;
      }
      if (timedOut || cancelled) return;
      setReady(true);
    })();

    return () => {
      cancelled = true;
      if (watchdog) clearTimeout(watchdog);
      watchdog = null;
      try {
        view?.close();
      } catch {
        // Ignore teardown errors.
      }
      try {
        el?.remove();
      } catch {
        // Ignore teardown errors.
      }
      try {
        void book?.close?.();
      } catch {
        // Ignore teardown errors.
      }
      viewRef.current = null;
      bookRef.current = null;
    };
    // One book per src. Position/theme callbacks ride refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const themeCss = useCallback(
    (size: number) => {
      const fg = dark ? "#f0ebe0" : "#2b2a26";
      const bg = dark ? "#26231d" : "#fffdf8";
      return (
        `body { color: ${fg} !important; background: ${bg} !important; ` +
        `font-family: ${SERIF} !important; font-size: ${size}px !important; line-height: 1.7 !important; } ` +
        `p { font-size: ${size}px !important; line-height: 1.7 !important; }`
      );
    },
    [dark],
  );

  // Apply the first theme as soon as the view is ready.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !ready) return;
    try {
      view.renderer.setStyles(themeCss(fontSize));
    } catch {
      // A theme miss must never blank the book.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Theme (colors + font size) re-applied without rebuilding the view, then
  // re-anchored at the captured fraction so a reflow never jumps pages.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !ready) return;
    try {
      view.renderer.setStyles(themeCss(fontSize));
      const anchor = anchorRef.current;
      anchorRef.current = null;
      if (anchor != null) {
        const task = view.goTo({ fraction: anchor }) as Promise<void> | void;
        if (task && typeof (task as Promise<void>).catch === "function") {
          (task as Promise<void>).catch(() => {
            // A missed anchor must never blank the book.
          });
        }
      }
    } catch {
      // A theme miss must never blank the book.
    }
  }, [dark, fontSize, ready, themeCss]);

  const goTo = useCallback((href: string) => {
    setTocOpen(false);
    try {
      const task = viewRef.current?.goTo(href) as Promise<void> | void;
      if (task && typeof (task as Promise<void>).catch === "function") {
        (task as Promise<void>).catch(() => {
          // Ignore bad hrefs.
        });
      }
    } catch {
      // Ignore bad hrefs.
    }
  }, []);

  const toggleExpanded = useCallback((href: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(href)) next.delete(href);
      else next.add(href);
      return next;
    });
  }, []);

  // Shrink/grow the text but stay on the same words: snapshot the live
  // fraction before the reflow; the theme effect re-opens at it after.
  const changeFontSize = useCallback((delta: number) => {
    try {
      const last = viewRef.current?.lastLocation as { fraction?: unknown } | undefined;
      const frac = last && typeof last.fraction === "number" ? last.fraction : NaN;
      if (Number.isFinite(frac)) anchorRef.current = Math.min(1, Math.max(0, frac));
    } catch {
      // No anchor — the size still changes, the page just reflows.
    }
    setFontSize((s) => Math.min(24, Math.max(13, s + delta)));
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    try {
      if (dir === 1) viewRef.current?.next();
      else viewRef.current?.prev();
    } catch {
      // Ignore navigation races.
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "Escape") setTocOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step]);

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-center text-sm text-ink-600">
        Could not open this book: {error}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Book. The container always mounts at full size so the view measures
          real dimensions at setup; the loading card overlays it until ready.
          Absolute positioning gives the custom element a definite size from
          the fixed-height (h-dvh) page chain above. */}
      <div className="relative min-h-0 flex-1">
        <div ref={containerRef} className="absolute inset-0" />
        {/* Page-turn tap zones: tapping the left/right edge turns pages, so
            no arrow buttons are needed and the bar stays compact. */}
        {ready && (
          <>
            <button
              type="button"
              aria-label="Previous page"
              onClick={() => step(-1)}
              className="absolute inset-y-0 left-0 z-10 w-16 bg-transparent transition-colors active:bg-black/5 sm:w-20"
            />
            <button
              type="button"
              aria-label="Next page"
              onClick={() => step(1)}
              className="absolute inset-y-0 right-0 z-10 w-16 bg-transparent transition-colors active:bg-black/5 sm:w-20"
            />
          </>
        )}
        {!ready && (
          <div className="absolute inset-0 bg-card">
            <ReaderLoading message={stage} />
          </div>
        )}
      </div>

      {/* Progress hairline */}
      <div className="h-1 w-full bg-cream-200 dark:bg-cream-300/20">
        <div className="h-full bg-forest-600 transition-[width]" style={{ width: `${percent}%` }} />
      </div>

      {/* Slim bottom controls: back, title, chapters, text size. The page
          itself is the whole interface — no header, no status text. */}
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
          onClick={() => setTocOpen(true)}
          aria-label="Chapters"
          aria-haspopup="dialog"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <List className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label="Smaller text"
          onClick={() => changeFontSize(-1)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <Minus className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label="Larger text"
          onClick={() => changeFontSize(1)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition-colors hover:bg-cream-100"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>

      {/* Chapter tree popup */}
      {tocOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          onClick={() => setTocOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chapters"
            className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Chapters</h2>
              <button
                type="button"
                aria-label="Close chapters"
                onClick={() => setTocOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {toc.length > 0 ? (
                <ChapterTree
                  nodes={toc}
                  depth={0}
                  currentHref={currentHref}
                  expanded={expanded}
                  onToggle={toggleExpanded}
                  onSelect={goTo}
                />
              ) : (
                <p className="px-2 py-4 text-center text-sm text-ink-600">
                  This book has no chapter list.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
