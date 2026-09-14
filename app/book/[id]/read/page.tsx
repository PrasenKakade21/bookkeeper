"use client";

/**
 * In-shelf reader for an ebook (a book with an imported local EPUB/PDF).
 * Opening this route auto-starts a reading session; the reader's back button
 * opens the End Session dialog prefilled with the tracked position mapped
 * onto book pages, and saving lands back on the book details page.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BookOpenText } from "lucide-react";
import EndSessionDialog from "@/components/EndSessionDialog";
import EpubReader from "@/components/localbooks/EpubReader";
import FoliateReader from "@/components/localbooks/FoliateReader";
import PdfReader from "@/components/localbooks/PdfReader";
import TxtReader from "@/components/localbooks/TxtReader";
import type { Book } from "@/data/books";
import { minutesBetween, useNow } from "@/hooks/useNow";
import { localBookUrl, revokeLocalUrl } from "@/lib/localbooks/files";
import { getLocalBook, saveLocalBookPosition, updateLocalBook } from "@/lib/localbooks/store";
import type { LocalBookMeta } from "@/lib/localbooks/types";
import { useBooks } from "@/store/books";

function useDarkMode(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setDark(el.getAttribute("data-theme") === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex h-dvh w-full max-w-3xl flex-col px-4 py-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-card">
        {children}
      </div>
    </main>
  );
}

function EbookReadView({ book }: { book: Book }) {
  const router = useRouter();
  const dark = useDarkMode();
  const now = useNow();
  const { activeSession, startSession, endActiveSession, addSession, updateBook, ready } = useBooks();

  // The attached file can be swapped (re-attach) without leaving the page.
  const [fileId, setFileId] = useState<string | null>(book.localFileId ?? null);
  const [meta, setMeta] = useState<LocalBookMeta | null | undefined>(undefined);
  const [src, setSrc] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  // Live reading position: percent for EPUB, page for PDF.
  const [livePercent, setLivePercent] = useState(0);
  const [livePage, setLivePage] = useState(1);
  const [fileTotal, setFileTotal] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Async wrapper: localStorage reads stay out of render (and out of the
    // effect body, which the lint rules keep render-pure).
    (async () => {
      if (!fileId) {
        if (!cancelled) setMeta(null);
        return;
      }
      const entry = getLocalBook(fileId) ?? null;
      if (cancelled) return;
      setMeta(entry);
      if (entry?.kind === "pdf") {
        const p = entry.position ? Number(entry.position) : NaN;
        setLivePage(Number.isFinite(p) && p > 0 ? Math.floor(p) : 1);
        setFileTotal(entry.pageCount);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fileId]);

  useEffect(() => {
    if (!meta) return;
    let cancelled = false;
    // src/fileError reset lives in reattachFile (the only path that swaps
    // the file) — the effect body only subscribes to the async load.
    localBookUrl(meta.id, meta.kind).then(
      (url) => {
        if (!cancelled) setSrc(url);
      },
      () => {
        if (!cancelled) {
          setFileError(
            "The stored file is missing — it may have been cleared with site data. Attach the file again to keep reading.",
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [meta]);

  useEffect(
    () => () => {
      revokeLocalUrl(src);
    },
    // Revoke the blob URL once on unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Auto-start a session on open — unless another book already has one.
  // doneRef stops the effect below from starting a *fresh* session in the
  // gap between ending ours and leaving the page (that reborn session is
  // why saved sessions used to look never-ended).
  const doneRef = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (activeSession) return;
    if (doneRef.current) return;
    void startSession(book.id, book.currentPage);
  }, [ready, activeSession, book.id, book.currentPage, startSession]);

  const mine = ready && activeSession?.bookId === book.id ? activeSession : null;
  const blocked = activeSession && activeSession.bookId !== book.id ? activeSession : null;

  const handleEpubPosition = useCallback(
    (cfi: string) => {
      if (fileId) saveLocalBookPosition(fileId, cfi);
    },
    [fileId],
  );

  const handlePdfPosition = useCallback(
    (page: number) => {
      if (fileId) saveLocalBookPosition(fileId, String(page));
      setLivePage(page);
    },
    [fileId],
  );

  // Foliate (mobi/fb2) and TXT positions are 0-1 fraction strings.
  const handleFractionPosition = useCallback(
    (fraction: string) => {
      if (fileId) saveLocalBookPosition(fileId, fraction);
    },
    [fileId],
  );

  const handlePdfTotal = useCallback(
    (total: number) => {
      if (fileId) updateLocalBook(fileId, { pageCount: total });
      setFileTotal(total);
    },
    [fileId],
  );

  const handleProgress = useCallback((pct: number) => {
    setLivePercent(pct);
  }, []);

  // Re-attach swaps the stored bytes onto this book (used for missing
  // files and for files that live on another device — bytes never sync).
  const reattachFile = useCallback(
    async (file: File) => {
      setAttaching(true);
      setFileError(null);
      // Clear the old bytes immediately so the reader unmounts while the
      // replacement imports; the load effect picks up the new file after.
      setSrc(null);
      try {
        // Dynamic import: the parse libraries stay out of this route's
        // bundle until a re-attach actually needs them.
        const { importLocalFile } = await import("@/lib/localbooks/import");
        const imported = await importLocalFile(file);
        const patch: Partial<Book> =
          imported.kind === "pdf" && book.totalPages === 0 && imported.pageCount
            ? { localFileId: imported.id, totalPages: imported.pageCount }
            : { localFileId: imported.id };
        await updateBook(book.id, patch);
        setFileId(imported.id);
      } catch (e) {
        setFileError(e instanceof Error ? e.message : "Couldn't read that file.");
      } finally {
        setAttaching(false);
      }
    },
    [book.id, book.totalPages, updateBook],
  );

  const openAttachPicker = useCallback(() => {
    const picker = (
      window as Window & {
        showOpenFilePicker?: (options?: object) => Promise<{ getFile: () => Promise<File> }[]>;
      }
    ).showOpenFilePicker;
    if (picker) {
      picker
        .call(window, {
          multiple: false,
          types: [
            {
              description: "Ebooks",
              accept: {
                "application/epub+zip": [".epub"],
                "application/pdf": [".pdf"],
                "application/x-mobipocket-ebook": [".mobi", ".azw", ".azw3"],
                "application/x-fictionbook+xml": [".fb2"],
                "text/plain": [".txt"],
              },
            },
          ],
        })
        .then(async (handles) => {
          const first = handles[0];
          if (first) await reattachFile(await first.getFile());
        })
        .catch(() => {
          // User cancelled the picker — stay quiet.
        });
    } else {
      // Firefox / Safari / mobile: the hidden file input below takes over.
      attachInputRef.current?.click();
    }
  }, [reattachFile]);

  const handleSave = (result: { toPage: number; minutes: number }) => {
    if (!mine) return;
    doneRef.current = true;
    void (async () => {
      await addSession(book.id, {
        fromPage: mine.startPage,
        toPage: result.toPage,
        minutes: result.minutes,
      });
      await endActiveSession();
      // Replace (not push): the reader must not stay in history, or the
      // book page's back button would walk straight back into it.
      router.replace(`/book/${book.id}`);
    })();
  };

  const handleDiscard = () => {
    doneRef.current = true;
    void (async () => {
      await endActiveSession();
      router.replace(`/book/${book.id}`);
    })();
  };

  if (!meta || fileError) {
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <p className="text-[14px] text-ink-600">
            {meta === undefined || attaching
              ? "Loading book…"
                : (fileError ?? "This ebook has no readable file attached.")}
          </p>
          {meta !== undefined && !attaching ? (
            <button
              onClick={openAttachPicker}
              className="rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
            >
              Attach the ebook file
            </button>
          ) : null}
          <input
            ref={attachInputRef}
            type="file"
            accept=".epub,.pdf,.mobi,.azw,.azw3,.fb2,.txt,application/epub+zip,application/pdf"
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void reattachFile(file);
            }}
          />
        </div>
      </Shell>
    );
  }

  if (blocked) {
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <p className="text-[14px] text-ink-600">
            You&apos;re in the middle of another book&apos;s session — finish it before reading here.
          </p>
          <Link
            href={`/book/${blocked.bookId}/session`}
            className="rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
          >
            Go to that session
          </Link>
        </div>
      </Shell>
    );
  }

  const startPage = mine?.startPage ?? book.currentPage;
  // Map the live file position onto book pages for the end dialog.
  let maxPage = startPage + 500;
  let reached: number | null = null;
  if (meta.kind === "pdf" && fileTotal) {
    if (book.totalPages > 0) {
      maxPage = Math.max(startPage, book.totalPages);
      reached = Math.min(
        maxPage,
        Math.max(startPage, Math.round((livePage / fileTotal) * book.totalPages)),
      );
    } else {
      maxPage = Math.max(startPage, fileTotal);
      reached = Math.min(maxPage, Math.max(startPage, livePage));
    }
  } else if (book.totalPages > 0) {
    maxPage = Math.max(startPage, book.totalPages);
    reached = Math.min(
      maxPage,
      Math.max(startPage, Math.round((livePercent / 100) * book.totalPages)),
    );
  }

  const goBack = mine ? () => setDialogOpen(true) : () => router.replace(`/book/${book.id}`);
  const initialPdfPage = meta.kind === "pdf" && meta.position ? Number(meta.position) : null;

  // Reflowable kinds (everything but PDF) have no real pages: the dialog
  // shows a fixed percent readout (minutes stay editable) instead of the
  // page stepper.
  const isReflowable = meta.kind !== "pdf";
  const livePct = Math.round(livePercent);
  const startPct =
    isReflowable && book.totalPages > 0
      ? Math.round((startPage / Math.max(1, book.totalPages)) * 100)
      : null;

  return (
    <Shell>
      {!src || !mine ? (
        <p className="p-10 text-center text-sm text-ink-600">
          {!mine ? "Starting session…" : "Loading book…"}
        </p>
      ) : meta.kind === "epub" ? (
        <EpubReader
          src={src}
          title={book.title}
          initialCfi={meta.position}
          dark={dark}
          onPosition={handleEpubPosition}
          onProgress={handleProgress}
          onBack={goBack}
        />
      ) : meta.kind === "mobi" || meta.kind === "fb2" ? (
        <FoliateReader
          src={src}
          title={book.title}
          initialFraction={meta.position}
          dark={dark}
          onPosition={handleFractionPosition}
          onProgress={handleProgress}
          onBack={goBack}
        />
      ) : meta.kind === "txt" ? (
        <TxtReader
          src={src}
          title={book.title}
          initialFraction={meta.position}
          dark={dark}
          onPosition={handleFractionPosition}
          onProgress={handleProgress}
          onBack={goBack}
        />
      ) : (
        <PdfReader
          src={src}
          title={book.title}
          initialPage={Number.isFinite(initialPdfPage) ? initialPdfPage : null}
          totalPages={meta.pageCount}
          dark={dark}
          onPosition={handlePdfPosition}
          onTotalPages={handlePdfTotal}
          onProgress={handleProgress}
          onBack={goBack}
        />
      )}
      {dialogOpen && mine ? (
        <EndSessionDialog
          key={mine.startedAt}
          startPage={mine.startPage}
          maxPage={maxPage}
          defaultMinutes={minutesBetween(mine.startedAt, now)}
          defaultToPage={reached ?? undefined}
          // Ebook sessions may end where they started — the time counts.
          allowSamePage
          progressLabel={isReflowable ? `${livePct}%` : undefined}
          startLabel={startPct != null ? `Started at ${startPct}%` : undefined}
          onClose={() => setDialogOpen(false)}
          onSave={handleSave}
          onDiscard={handleDiscard}
        />
      ) : null}
    </Shell>
  );
}

export default function EbookReadPage() {
  const params = useParams<{ id: string }>();
  const { ready, getBook } = useBooks();
  const book = ready ? getBook(params.id) : undefined;

  if (!ready) {
    return (
      <Shell>
        <p className="p-10 text-center text-sm text-ink-600">Opening your library…</p>
      </Shell>
    );
  }

  if (!book) {
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cream-100 text-ink-400">
            <BookOpenText className="h-5 w-5" strokeWidth={1.7} />
          </span>
          <h1 className="font-serif-display text-[20px] font-semibold text-ink-900">
            This book isn&apos;t on your shelf
          </h1>
          <Link
            href="/library"
            className="mt-2 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
          >
            Back to My Library
          </Link>
        </div>
      </Shell>
    );
  }

  if (book.kind !== "ebook" || !book.localFileId) {
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <p className="text-[14px] text-ink-600">
            Only ebooks with an attached file can be read here.
          </p>
          <Link
            href={`/book/${book.id}`}
            className="rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
          >
            Back to the book
          </Link>
        </div>
      </Shell>
    );
  }

  return <EbookReadView key={book.id} book={book} />;
}
