"use client";

import { useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Barcode, Bookmark, Check, ChevronDown, LoaderCircle, Plus, X } from "lucide-react";
import BackButton from "@/components/BackButton";
import BarcodeScanner from "@/components/BarcodeScanner";
import BookCover from "@/components/BookCover";
import OpenLibrarySearch from "@/components/OpenLibrarySearch";
import { OWNERSHIP_LABEL, STATUS_LABEL, type Book, type BookStatus, type Ownership } from "@/data/books";
import { lookupByIsbn, type OpenLibrarySearchHit } from "@/lib/openlibrary";
import { ensureLocalCover } from "@/lib/covers";
import { previewCoverFor, useBooks } from "@/store/books";

const GENRES = [
  "Fiction",
  "Fantasy",
  "Sci-Fi",
  "Memoir",
  "History",
  "Self Help",
  "Philosophy",
  "Spirituality",
  "Technology",
  "Science",
  "Poetry",
  "Other",
];

const READING_STATUSES: [BookStatus, string][] = [
  ["want-to-read", STATUS_LABEL["want-to-read"]],
  ["reading", STATUS_LABEL.reading],
  ["read", STATUS_LABEL.read],
];

const OWNERSHIP_OPTIONS: [Ownership | "", string][] = [
  ["", "Neither (borrowed, etc.)"],
  ["owned", OWNERSHIP_LABEL.owned],
  ["want-to-buy", OWNERSHIP_LABEL["want-to-buy"]],
];

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-900">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-2xl border border-line bg-card px-4 py-3 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-forest-500";

export default function AddBookPage() {
  const router = useRouter();
  const { addBook } = useBooks();

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [genre, setGenre] = useState("Fiction");
  const [status, setStatus] = useState<BookStatus>("want-to-read");
  const [ownership, setOwnership] = useState<Ownership | "">("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [sourceYear, setSourceYear] = useState<number | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [isbnState, setIsbnState] = useState<"idle" | "looking" | "missing">("idle");
  const [scannedIsbn, setScannedIsbn] = useState<string | null>(null);

  const canSave = title.trim().length > 0;
  // Only hand next/image a real http(s) URL — anything else falls back to
  // the typographic cover instead of throwing an invalid-src runtime error.
  const isRemoteCover = !!coverUrl && /^https?:\/\//.test(coverUrl);

  const preview: Book = useMemo(
    () => ({
      id: "preview",
      title: title.trim() || "Book title",
      author: author.trim() || "Author name",
      status,
      genre,
      totalPages: 0,
      currentPage: 0,
      addedAt: "",
      addedOrder: 0,
      cover: previewCoverFor(title.trim() || "Book title", author.trim() || "Author name"),
    }),
    [title, author, status, genre],
  );

  const applyHit = (hit: OpenLibrarySearchHit) => {
    setTitle(hit.title);
    setAuthor(hit.author === "Unknown" ? "" : hit.author);
    setPages(hit.pages ? `${hit.pages}` : "");
    setCoverUrl(hit.coverUrl);
    setSourceYear(hit.firstPublishYear);
  };

  const save = () => {
    if (!canSave) return;
    const totalPages = Math.max(0, parseInt(pages.replace(/[^0-9]/g, ""), 10) || 0);
    addBook({
      title,
      author,
      status,
      ownership: ownership === "" ? undefined : ownership,
      genre,
      totalPages,
      coverUrl: coverUrl ?? undefined,
      publishYear: sourceYear,
    });
    // Warm the on-device cover cache so the library shows the real cover
    // immediately; the library would lazily fetch it on first render anyway.
    if (coverUrl) void ensureLocalCover(coverUrl);
    router.push("/library");
  };

  const handleScanned = async (code: string) => {
    const isbn = code.replace(/[^0-9Xx]/g, "");
    setScannerOpen(false);
    setScannedIsbn(isbn);
    setIsbnState("looking");
    try {
      const found = await lookupByIsbn(isbn);
      if (found) {
        setTitle(found.title);
        setAuthor(found.author === "Unknown" ? "" : found.author);
        setPages(found.pages ? `${found.pages}` : "");
        setCoverUrl(found.coverUrl);
        setSourceYear(found.publishYear);
        setIsbnState("idle");
      } else {
        setIsbnState("missing");
      }
    } catch {
      setIsbnState("missing");
    }
  };

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Add Book
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <div className="mt-5 flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <OpenLibrarySearch onSelect={applyHit} />
            </div>
            <button
              onClick={() => {
                setIsbnState("idle");
                setScannerOpen(true);
              }}
              aria-label="Scan book barcode"
              title="Scan book barcode"
              className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900"
            >
              <Barcode className="h-5 w-5" strokeWidth={1.9} />
            </button>
          </div>
          {isbnState !== "idle" ? (
            <p className="mt-2 flex items-center gap-1.5 text-[12.5px] tabular-nums text-ink-600" aria-live="polite">
              {isbnState === "looking" ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                  Looking up ISBN {scannedIsbn} on Open Library…
                </>
              ) : (
                <>
                  No match for ISBN {scannedIsbn} — add it manually below.
                </>
              )}
            </p>
          ) : null}

          <h2 className="font-serif-display mt-6 text-[16px] font-semibold text-ink-900">
            Or add manually
          </h2>

          <div className="mt-3 flex flex-col gap-4">
            <Field label="Title">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Book title"
                aria-label="Book title"
                className={inputCls}
              />
            </Field>

            <Field label="Author">
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name"
                aria-label="Author name"
                autoComplete="off"
                className={inputCls}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Pages">
                <input
                  value={pages}
                  onChange={(e) => setPages(e.target.value)}
                  placeholder="e.g. 320"
                  aria-label="Total pages"
                  inputMode="numeric"
                  autoComplete="off"
                  className={inputCls}
                />
              </Field>
              <Field label="Genre">
                <span className="relative block">
                  <select
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    aria-label="Genre"
                    className={`${inputCls} appearance-none pr-10`}
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" strokeWidth={2} />
                </span>
              </Field>
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                Cover <span className="font-normal text-ink-400">(optional)</span>
              </span>
              <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-3.5">
                {isRemoteCover ? (
                  <span className="block h-[96px] w-[68px] shrink-0 overflow-hidden rounded-[8px] border border-line">
                    <Image
                      src={coverUrl as string}
                      alt="Selected cover"
                      width={68}
                      height={96}
                      className="h-full w-full object-cover"
                    />
                  </span>
                ) : (
                  <BookCover book={preview} size="row" />
                )}
                <div className="min-w-0 flex-1">
                  {isRemoteCover ? (
                    <>
                      <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-900">
                        <Check className="h-3.5 w-3.5 text-forest-600" strokeWidth={2.4} />
                        Illustrated cover
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-ink-600">
                        From Open Library{sourceYear ? ` · ${sourceYear}` : ""}.
                      </p>
                      <button
                        onClick={() => {
                          setCoverUrl(null);
                          setSourceYear(null);
                        }}
                        className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-600 hover:text-ink-900"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                        Use typographic cover instead
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-[13px] font-medium text-ink-900">Typographic cover</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-600">
                        Search above to find an illustrated cover, or keep this quiet
                        typographic one.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Reading">
                <span className="relative block">
                  <Bookmark className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" strokeWidth={1.9} />
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as BookStatus)}
                    aria-label="Reading status"
                    className={`${inputCls} appearance-none pl-11 pr-10`}
                  >
                    {READING_STATUSES.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" strokeWidth={2} />
                </span>
              </Field>

              <Field label="Ownership">
                <span className="relative block">
                  <select
                    value={ownership}
                    onChange={(e) => setOwnership(e.target.value as Ownership | "")}
                    aria-label="Ownership"
                    className={`${inputCls} appearance-none pr-10`}
                  >
                    {OWNERSHIP_OPTIONS.map(([key, label]) => (
                      <option key={label} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" strokeWidth={2} />
                </span>
              </Field>
            </div>

            {!canSave ? (
              <p className="flex items-center gap-1.5 text-[12.5px] text-ink-400">
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Give your book a title to save it.
              </p>
            ) : null}
            <button
              onClick={save}
              disabled={!canSave}
              className="flex h-12 w-full items-center justify-center rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save Book
            </button>
          </div>
        </main>
      </div>

      {scannerOpen ? (
        <BarcodeScanner onDetected={handleScanned} onClose={() => setScannerOpen(false)} />
      ) : null}
    </div>
  );
}
