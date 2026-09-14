"use client";

/**
 * Library import: pick a Goodreads / StoryGraph CSV export, preview what
 * will land on the shelf (with duplicates flagged), then bulk-insert.
 * Parsing is fully client-side — the file never leaves the device.
 */

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, FileUp, LoaderCircle, TriangleAlert } from "lucide-react";
import BackButton from "@/components/BackButton";
import { StatusPill } from "@/components/BookListRow";
import { STATUS_LABEL, findDuplicates } from "@/data/books";
import {
  IMPORT_SOURCE_LABEL,
  parseLibraryCsv,
  type ImportCandidate,
  type ImportParseResult,
} from "@/lib/import/csv";
import { resolveImportCovers } from "@/lib/import/covers";
import { useBooks, type BulkBookInput } from "@/store/books";

type Stage = "pick" | "parsing" | "preview" | "importing" | "done";

const PREVIEW_ROW_LIMIT = 100;

function formatAddedAt(ms: number | undefined): string {
  if (ms == null) return "Just now";
  try {
    return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return "Just now";
  }
}

/** Oldest-added first so shelf order matches the export's history. */
function toBulkInputs(
  candidates: ImportCandidate[],
  coverUrls?: (string | null)[],
): BulkBookInput[] {
  const base = Date.now();
  // Zip covers before sorting — the URLs arrive aligned to the
  // pre-sort order, and sorting afterwards would misalign them.
  return candidates
    .map((c, i) => ({ c, cover: coverUrls?.[i] ?? undefined }))
    .sort((a, b) => (a.c.addedAtMs ?? Infinity) - (b.c.addedAtMs ?? Infinity))
    .map(({ c, cover }, i) => ({
      title: c.title,
      author: c.author,
      status: c.status,
      ownership: c.ownership,
      genre: "Fiction",
      totalPages: c.totalPages,
      publishYear: c.publishYear ?? null,
      coverUrl: cover,
      addedAt: formatAddedAt(c.addedAtMs),
      addedOrder: base + i,
      finishedMonth: c.finishedMonth,
    }));
}

const DISCLOSURES = [
  "Star ratings and written reviews don't transfer — the shelf has no place for them yet.",
  "Only the finish month transfers, not the year.",
  "StoryGraph Did-Not-Finish books arrive as Want to Read.",
  "Everything imports as a physical book — attach an ebook file later to read it here.",
  "Covers are looked up on Open Library when the option is on (needs internet); books without a match keep their typographic cover.",
  "Your file is parsed on this device and never uploaded anywhere.",
];

export default function ImportPage() {
  const { books, bulkAddBooks } = useBooks();
  const [stage, setStage] = useState<Stage>("pick");
  const [result, setResult] = useState<ImportParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [phase, setPhase] = useState<"covers" | "saving">("saving");
  const [fetchCovers, setFetchCovers] = useState(true);
  const [imported, setImported] = useState(0);
  const [coversFound, setCoversFound] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const rows = useMemo(() => {
    if (!result) return [];
    return result.candidates.map((candidate) => ({
      candidate,
      onShelf: findDuplicates(books, candidate.title, candidate.author).length > 0,
    }));
  }, [result, books]);
  const fresh = useMemo(() => rows.filter((r) => !r.onShelf), [rows]);
  const dupCount = rows.length - fresh.length;

  const reset = () => {
    setResult(null);
    setError(null);
    setProgress({ done: 0, total: 0 });
    setPhase("saving");
    setImported(0);
    setCoversFound(0);
    setStage("pick");
  };

  const parseFile = async (file: File) => {
    setError(null);
    setStage("parsing");
    // Let the stage paint before the (potentially large) synchronous parse.
    await new Promise((r) => setTimeout(r, 30));
    try {
      setResult(await parseLibraryCsv(file));
      setStage("preview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that file.");
      setStage("pick");
    }
  };

  const openPicker = () => {
    const picker = (
      window as Window & {
        showOpenFilePicker?: (options?: object) => Promise<{ getFile: () => Promise<File> }[]>;
      }
    ).showOpenFilePicker;
    if (picker) {
      picker
        .call(window, {
          multiple: false,
          types: [{ description: "CSV exports", accept: { "text/csv": [".csv"] } }],
        })
        .then(async (handles) => {
          const first = handles[0];
          if (first) await parseFile(await first.getFile());
        })
        .catch(() => {
          // User cancelled the picker — stay quiet.
        });
    } else {
      inputRef.current?.click();
    }
  };

  const confirmImport = async () => {
    if (fresh.length === 0) return;
    const cands = fresh.map((r) => r.candidate);
    setStage("importing");
    // Covers resolve before the bulk insert so each book is written once,
    // cover included. ISBN hits are instant URL construction; only
    // ISBN-less books cost a search each (worker pool inside).
    let covers: (string | null)[] = cands.map(() => null);
    if (fetchCovers) {
      const needsSearch = cands.some((c) => !c.isbn);
      if (needsSearch) {
        setPhase("covers");
        setProgress({ done: 0, total: cands.filter((c) => !c.isbn).length });
      }
      covers = await resolveImportCovers(
        cands,
        needsSearch ? { onProgress: (done, total) => setProgress({ done, total }) } : undefined,
      );
    }
    setCoversFound(covers.filter(Boolean).length);
    setPhase("saving");
    setProgress({ done: 0, total: cands.length });
    await bulkAddBooks(
      toBulkInputs(cands, covers),
      (done, total) => setProgress({ done, total }),
    );
    setImported(cands.length);
    setStage("done");
  };

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-16 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/add" />
            <h1 className="font-serif-display text-[22px] font-semibold text-ink-900">
              Import library
            </h1>
          </div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">
            Bring your books from Goodreads or StoryGraph with a CSV export. Goodreads: My Books
            → Import and export. StoryGraph: Profile → Export.
          </p>

          {error ? (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-[#e3c2c2] bg-[#f6e8e8] px-4 py-3 text-[13.5px] text-[#7d2f2f] dark:border-[#5a3030] dark:bg-[#3d2b2b] dark:text-[#e2b8b8]"
            >
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              {error}
            </p>
          ) : null}

          {stage === "pick" || stage === "parsing" ? (
            <button
              onClick={openPicker}
              disabled={stage === "parsing"}
              className="mt-4 flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed border-line bg-card px-4 py-6 leading-snug transition-colors hover:border-forest-500 disabled:opacity-60"
            >
              {stage === "parsing" ? (
                <>
                  <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2} />
                  <span className="mt-1 text-[14px] font-medium text-ink-900">
                    Reading your export…
                  </span>
                </>
              ) : (
                <>
                  <FileUp className="h-5 w-5" strokeWidth={2} />
                  <span className="mt-1 text-[14px] font-medium text-ink-900">
                    Choose a CSV file
                  </span>
                  <span className="text-[12px] font-normal text-ink-400">
                    Goodreads or StoryGraph export
                  </span>
                </>
              )}
            </button>
          ) : null}
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void parseFile(file);
            }}
          />

          {stage === "preview" && result ? (
            <div className="mt-4">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-cream-100 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-ink-900">
                  {IMPORT_SOURCE_LABEL[result.source].toUpperCase()}
                </span>
                <p className="text-[13.5px] text-ink-600" aria-live="polite">
                  {fresh.length} new · {dupCount} already on shelf
                  {result.skipped.length > 0 ? ` · ${result.skipped.length} unreadable` : ""}
                </p>
              </div>

              <ul className="mt-3 max-h-72 overflow-auto rounded-2xl border border-line bg-card">
                {rows.slice(0, PREVIEW_ROW_LIMIT).map((r, i) => (
                  <li
                    key={`${r.candidate.title}-${r.candidate.author}-${i}`}
                    className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-left last:border-b-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-ink-900">
                        {r.candidate.title}
                      </p>
                      <p className="truncate text-[12.5px] text-ink-600">
                        {r.candidate.author} · {STATUS_LABEL[r.candidate.status]}
                      </p>
                    </div>
                    {r.onShelf ? (
                      <span className="shrink-0 rounded-full bg-cream-100 px-2.5 py-1 text-[11px] font-medium text-ink-600">
                        On shelf
                      </span>
                    ) : (
                      <StatusPill status={r.candidate.status} />
                    )}
                  </li>
                ))}
              </ul>
              {rows.length > PREVIEW_ROW_LIMIT ? (
                <p className="mt-1.5 text-center text-[12.5px] text-ink-600">
                  …and {rows.length - PREVIEW_ROW_LIMIT} more
                </p>
              ) : null}
              {result.skipped.length > 0 ? (
                <p className="mt-2 text-[12.5px] text-ink-600">
                  {result.skipped.length}{" "}
                  {result.skipped.length === 1 ? "row" : "rows"} had no usable title and{" "}
                  {result.skipped.length === 1 ? "was" : "were"} left out.
                </p>
              ) : null}

              <div className="mt-3 rounded-2xl border border-line bg-card px-4 py-3">
                <p className="text-[12.5px] font-medium text-ink-900">Good to know</p>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {DISCLOSURES.map((d) => (
                    <li key={d} className="text-[12.5px] leading-relaxed text-ink-600">
                      · {d}
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={confirmImport}
                disabled={fresh.length === 0}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Check className="h-5 w-5" strokeWidth={2.2} />
                {fresh.length === 0
                  ? "Nothing new to import"
                  : `Import ${fresh.length} ${fresh.length === 1 ? "book" : "books"}`}
              </button>
              <label className="mt-2 flex cursor-pointer items-center gap-2.5 rounded-2xl px-4 py-2.5 text-[13.5px] text-ink-900">
                <input
                  type="checkbox"
                  checked={fetchCovers}
                  onChange={(e) => setFetchCovers(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-forest-600"
                />
                Fetch book covers from Open Library
              </label>
              <button
                onClick={reset}
                className="mt-2 h-11 w-full rounded-2xl text-[14px] font-medium text-ink-600 transition-colors hover:bg-cream-100"
              >
                Choose a different file
              </button>
            </div>
          ) : null}

          {stage === "importing" ? (
            <div className="mt-4 rounded-2xl border border-line bg-card px-4 py-5 text-center">
              <p className="text-[14px] font-medium text-ink-900" aria-live="polite">
                {phase === "covers"
                  ? `Finding covers ${progress.done} of ${progress.total}…`
                  : `Importing ${progress.done} of ${progress.total}…`}
              </p>
              <div
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-cream-200"
                role="progressbar"
                aria-valuenow={progress.done}
                aria-valuemin={0}
                aria-valuemax={progress.total}
              >
                <div
                  className="h-full rounded-full bg-forest-600 transition-[width]"
                  style={{
                    width: `${progress.total > 0 ? (progress.done / progress.total) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          ) : null}

          {stage === "done" ? (
            <div className="mt-4 rounded-2xl border border-line bg-card px-4 py-6 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-forest-600 text-cream-50">
                <Check className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <p className="font-serif-display mt-3 text-[17px] font-semibold text-ink-900">
                {imported} {imported === 1 ? "book" : "books"} on your shelf
              </p>
              {coversFound > 0 ? (
                <p className="mt-1 text-[13px] text-ink-600">
                  {coversFound} {coversFound === 1 ? "cover" : "covers"} fetched from Open
                  Library — the rest keep their typographic look.
                </p>
              ) : null}
              {dupCount > 0 ? (
                <p className="mt-1 text-[13px] text-ink-600">
                  {dupCount} {dupCount === 1 ? "was" : "were"} already there and left alone.
                </p>
              ) : null}
              <Link
                href="/library"
                className="mt-4 flex h-12 w-full items-center justify-center rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
              >
                View library
              </Link>
              <button
                onClick={reset}
                className="mt-2 h-11 w-full rounded-2xl text-[14px] font-medium text-ink-600 transition-colors hover:bg-cream-100"
              >
                Import another file
              </button>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
