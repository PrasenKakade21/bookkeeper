"use client";

/**
 * EPUB reader driven directly by epubjs (no wrapper).
 *
 * Deliberately avoids `book.locations.generate()`: precomputing a location
 * for every ~1k characters means parsing the whole book up front, which
 * blocks the main thread for tens of seconds on real-world files. Instead
 * progress is spine-based (current section / total sections) — coarse, but
 * the first page renders in ~a second. Position resume still uses exact CFIs.
 *
 * The book is opened from raw bytes, never from the blob URL: epubjs decides
 * the open strategy from the input type, and a `blob:` URL (no .epub
 * extension) is misread as an unarchived book, making it fetch
 * META-INF/container.xml over the network instead of unzipping the file.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, List, Minus, Plus, X } from "lucide-react";
import type { Book, NavItem, Rendition } from "epubjs";
import BackButton from "@/components/BackButton";
import ReaderLoading from "./ReaderLoading";

export interface LocalTocEntry {
  label: string;
  href: string;
}

interface EpubReaderProps {
  src: string;
  title: string;
  initialCfi: string | null;
  dark: boolean;
  onPosition: (cfi: string) => void;
  onToc?: (toc: LocalTocEntry[]) => void;
  // Live 0-100 progress for hosts that map it (e.g. a reading session).
  onProgress?: (percent: number) => void;
  // When set, the bottom-bar back button calls this (e.g. to confirm ending
  // a session) instead of navigating away directly.
  onBack?: () => void;
}

const SERIF = "Georgia, 'Times New Roman', serif";

export interface TocNode {
  label: string;
  href: string;
  children: TocNode[];
}

// What epubjs 0.3.x actually emits on "locationChanged": a flat object whose
// `start` is the CFI string itself (NOT a nested { cfi } object).
interface RenditionLocationPayload {
  index?: number;
  href?: string;
  start?: string;
  end?: string;
}

function buildToc(items: NavItem[] | undefined): TocNode[] {
  if (!items) return [];
  const out: TocNode[] = [];
  for (const item of items) {
    if (!item.href) continue;
    out.push({
      label: item.label?.trim() || "Untitled",
      href: item.href,
      children: buildToc(item.subitems),
    });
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

export default function EpubReader({ src, title, initialCfi, dark, onPosition, onToc, onProgress, onBack }: EpubReaderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const totalSectionsRef = useRef(0);
  // CFI of the first visible word, captured before a font-size change so the
  // reflowed page re-opens at the same spot instead of jumping randomly.
  const anchorCfiRef = useRef<string | null>(null);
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

  // Clean up location caches written by the previous (slow) viewer. They are
  // keyed `<book-id>-locations` and nothing else uses that suffix.
  useEffect(() => {
    try {
      const doomed: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.endsWith("-locations")) doomed.push(key);
      }
      for (const key of doomed) localStorage.removeItem(key);
    } catch {
      // Storage quirks must never break the reader.
    }
  }, []);

  // Build book + rendition once per file.
  useEffect(() => {
    let cancelled = false;
    let timedOut = false;
    let book: Book | null = null;
    let rendition: Rendition | null = null;
    let watchdog: ReturnType<typeof setTimeout> | null = null;

    (async () => {
      try {
        setStage("Starting reader…");
        const { default: ePub } = await import("epubjs");
        if (cancelled) return;
        setStage("Unpacking book…");
        const bytes = await (await fetch(src)).arrayBuffer();
        if (cancelled) return;
        book = ePub(bytes);
        bookRef.current = book;

        setStage("Finding chapters…");
        const nav = await book.loaded.navigation;
        if (cancelled) return;
        const tree = buildToc(nav.toc);
        setToc(tree);
        const open = new Set<string>();
        collectHrefs(tree, open);
        setExpanded(open);
        onTocRef.current?.(flattenToc(tree));

        // Section count for spine-based progress (internal list; epubjs is frozen at 0.3.x).
        try {
          const items = (book.spine as unknown as { items?: unknown }).items;
          totalSectionsRef.current = Array.isArray(items) ? items.length : 0;
        } catch {
          totalSectionsRef.current = 0;
        }

        const el = containerRef.current;
        if (!el) throw new Error("Reader container is missing.");
        // Measure the live container and pass pixels, not "100%" strings:
        // percentage heights resolve against the flex chain and have produced
        // zero-size startup layouts (invisible pages that only a later window
        // resize recovers).
        const measuredWidth = el.clientWidth;
        const measuredHeight = el.clientHeight;
        rendition = book.renderTo(el, {
          width: measuredWidth > 0 ? measuredWidth : "100%",
          height: measuredHeight > 0 ? measuredHeight : 600,
          flow: "paginated",
          spread: "none",
          resizeOnOrientationChange: true,
        });
        renditionRef.current = rendition;

        rendition.on("locationChanged", (loc: RenditionLocationPayload) => {
          const cfi = typeof loc.start === "string" ? loc.start : undefined;
          if (cfi) onPositionRef.current(cfi);
          const total = totalSectionsRef.current;
          const index = typeof loc.index === "number" ? loc.index : -1;
          if (total > 0 && index >= 0) {
            const pct = Math.min(100, Math.round(((index + 1) / total) * 100));
            setPercent(pct);
            onProgressRef.current?.(pct);
          }
          setCurrentHref(typeof loc.href === "string" ? loc.href : null);
        });

        try {
          setStage("Opening page…");
          // Open where the reader left off, else the first chapter
          // explicitly (a bare display() has left books silently blank),
          // else the rendition default.
          const firstChapter = tree[0]?.href ?? null;
          const target = initialCfi || firstChapter || undefined;

          // Never hang silently on "Opening page…": fail loudly instead.
          watchdog = setTimeout(() => {
            if (cancelled) return;
            timedOut = true;
            setError("The book took too long to open. Please try again.");
          }, 25000);

          try {
            if (target) await rendition.display(target);
            else await rendition.display();
          } catch {
            // Saved position may be stale (file replaced?) — start from the top.
            if (firstChapter) await rendition.display(firstChapter);
            else await rendition.display();
          }

          // A resolved display with no location is a silent blank page —
          // retry the explicit first chapter once before giving up.
          let located = false;
          try {
            const locatedAt = rendition.currentLocation() as unknown as {
              start?: { cfi?: string };
            } | null;
            located = !!locatedAt?.start?.cfi;
          } catch {
            located = false;
          }
          if (!located) {
            if (!firstChapter || target === firstChapter) {
              throw new Error("The book opened but showed no pages.");
            }
            await rendition.display(firstChapter);
          }

          // Self-heal the startup layout: wait for reportLocation's animation
          // frame (so rendition.location exists), then re-fit to the live
          // container. This is exactly what a manual window resize does — a
          // no-op when the size already matches, and a rebuild + restore from
          // the known location when startup measured garbage.
          await new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          });
          if (cancelled || timedOut) return;
          try {
            const box = containerRef.current;
            if (box && box.clientWidth > 0 && box.clientHeight > 0) {
              rendition.resize(box.clientWidth, box.clientHeight);
            }
          } catch {
            // A missed fit must never block the reveal.
          }
        } finally {
          if (watchdog) clearTimeout(watchdog);
          watchdog = null;
        }
        if (timedOut || cancelled) return;
        // NOTE: do NOT force rendition.resize() here. A manager resize clears
        // displayed views and restores them from rendition.location — which is
        // only set once reportLocation runs on the next animation frame.
        // Resizing in this same tick wipes the just-opened page with no
        // location to restore from: a permanent, silent blank. Late layout
        // changes are already handled by the ResizeObserver below (by then a
        // location exists, so the restore path works).
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not open this book.");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (watchdog) clearTimeout(watchdog);
      watchdog = null;
      try {
        rendition?.destroy();
      } catch {
        // Ignore teardown errors.
      }
      try {
        book?.destroy();
      } catch {
        // Ignore teardown errors.
      }
      bookRef.current = null;
      renditionRef.current = null;
    };
    // One book per src. Position/theme callbacks ride refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Theme (colors + font size) re-applied without rebuilding the rendition.
  // After a font-size change the text reflows, so re-open at the anchored
  // first-visible CFI captured by changeFontSize below.
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition || !ready) return;
    try {
      rendition.themes.register("bookkeeper", {
        body: {
          color: `${dark ? "#f0ebe0" : "#2b2a26"} !important`,
          background: `${dark ? "#26231d" : "#fffdf8"} !important`,
          "font-family": `${SERIF} !important`,
          "font-size": `${fontSize}px !important`,
          "line-height": "1.7 !important",
        },
        p: {
          "font-size": `${fontSize}px !important`,
          "line-height": "1.7 !important",
        },
      });
      rendition.themes.select("bookkeeper");
      const anchor = anchorCfiRef.current;
      anchorCfiRef.current = null;
      if (anchor) {
        rendition.display(anchor)?.catch(() => {
          // A missed anchor must never blank the book.
        });
      }
    } catch {
      // A theme miss must never blank the book.
    }
  }, [dark, fontSize, ready]);

  // Keep the pages fitted when the container size changes.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new ResizeObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          const rendition = renditionRef.current;
          const box = containerRef.current;
          if (rendition && box) rendition.resize(box.clientWidth, box.clientHeight);
        } catch {
          // Ignore resize races during teardown.
        }
      }, 150);
    });
    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const goTo = useCallback((href: string) => {
    setTocOpen(false);
    renditionRef.current?.display(href)?.catch(() => {
      // Ignore bad hrefs.
    });
  }, []);

  const toggleExpanded = useCallback((href: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(href)) next.delete(href);
      else next.add(href);
      return next;
    });
  }, []);

  // Shrink/grow the text but stay on the same words: snapshot the first
  // visible CFI before the reflow; the theme effect re-opens at it after.
  const changeFontSize = useCallback((delta: number) => {
    try {
      const loc = renditionRef.current?.currentLocation() as unknown as {
        start?: { cfi?: string };
      } | null;
      const cfi = loc?.start?.cfi;
      if (typeof cfi === "string" && cfi) anchorCfiRef.current = cfi;
    } catch {
      // No anchor — the size still changes, the page just reflows.
    }
    setFontSize((s) => Math.min(24, Math.max(13, s + delta)));
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    try {
      const task = dir === 1 ? renditionRef.current?.next() : renditionRef.current?.prev();
      task?.catch(() => {
        // Ignore navigation races.
      });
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
      {/* Book. The container always mounts at full size so epubjs measures
          real dimensions at setup; the loading card overlays it until ready.
          Absolute positioning gives the iframe host a definite size from the
          fixed-height (h-dvh) page chain above. */}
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
