"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Barcode, Bookmark, BookOpen, Check, ChevronDown, CircleCheck, FileUp, LoaderCircle, Package, Plus, ShoppingCart, TriangleAlert, X } from "lucide-react";
import BackButton from "@/components/BackButton";
import BarcodeScanner from "@/components/BarcodeScanner";
import BookCover from "@/components/BookCover";
import BottomNav from "@/components/BottomNav";
import OpenLibrarySearch from "@/components/OpenLibrarySearch";
import { DismissBackdrop, useDropdownDismiss, useDropdownFlip } from "@/components/useDropdownDismiss";
import { OWNERSHIP_LABEL, STATUS_LABEL, findDuplicates, fromDateInputValue, hasLoan, toDateInputValue, type Book, type BookStatus, type Ownership } from "@/data/books";
import { lookupByIsbn, searchLibraryBooks, type OpenLibrarySearchHit } from "@/lib/openlibrary";
import type { LocalBookKind } from "@/lib/localbooks/types";
import { coverProxyUrl, ensureLocalCover } from "@/lib/covers";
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

// Same pill pickers as the book details page (StatusEditor): icons,
// selected checkmarks and card-styled menus instead of native selects.
const READING_PICK_OPTIONS: { key: BookStatus; icon: typeof BookOpen }[] = [
  { key: "want-to-read", icon: Bookmark },
  { key: "reading", icon: BookOpen },
  { key: "read", icon: BookOpen },
];

const OWNERSHIP_PICK_OPTIONS: { key: Ownership | ""; icon: typeof Package }[] = [
  { key: "owned", icon: Package },
  { key: "want-to-buy", icon: ShoppingCart },
  { key: "lent", icon: ArrowUpRight },
  { key: "borrowed", icon: ArrowDownLeft },
  { key: "", icon: X },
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
  const { books, addBook, updateBook } = useBooks();

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [genre, setGenre] = useState("Fiction");
  const [status, setStatus] = useState<BookStatus>("want-to-read");
  const [ownership, setOwnership] = useState<Ownership | "">("");
  const [loanName, setLoanName] = useState("");
  const [loanDate, setLoanDate] = useState("");
  const [loanReturnBy, setLoanReturnBy] = useState("");
  const [openPicker, setOpenPicker] = useState<"reading" | "ownership" | null>(null);
  useDropdownDismiss(openPicker !== null, () => setOpenPicker(null));
  // Flip either menu above its pill when it would overflow the viewport bottom.
  const readingAnchorRef = useRef<HTMLButtonElement>(null);
  const readingMenuRef = useRef<HTMLUListElement>(null);
  const readingUp = useDropdownFlip(openPicker === "reading", readingAnchorRef, readingMenuRef);
  const ownershipAnchorRef = useRef<HTMLButtonElement>(null);
  const ownershipMenuRef = useRef<HTMLUListElement>(null);
  const ownershipUp = useDropdownFlip(openPicker === "ownership", ownershipAnchorRef, ownershipMenuRef);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [sourceYear, setSourceYear] = useState<number | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [isbnState, setIsbnState] = useState<"idle" | "looking" | "missing">("idle");
  const [scannedIsbn, setScannedIsbn] = useState<string | null>(null);
  // Ebook attachment: a local EPUB/PDF/Kindle/FB2/TXT copied into OPFS,
  // linked to the new book via localFileId. Prefills the form but never
  // overwrites typed input.
  const [attached, setAttached] = useState<{ id: string; kind: LocalBookKind; filename: string } | null>(null);
  const [ebookBusy, setEbookBusy] = useState(false);
  const [ebookStage, setEbookStage] = useState("");
  const [ebookError, setEbookError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canSave = title.trim().length > 0;
  // Warn — never block — when this title/author already sits on the shelf.
  const duplicates = useMemo(
    () => findDuplicates(books, title, author),
    [books, title, author],
  );
  // Only hand next/image a real http(s) URL — anything else falls back to
  // the typographic cover instead of throwing an invalid-src runtime error.
  const isRemoteCover = !!coverUrl && /^https?:\/\//.test(coverUrl);

  const preview: Book = useMemo(
    () => ({
      id: "preview",
      kind: attached ? "ebook" : "physical",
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
    [title, author, status, genre, attached],
  );

  const applyHit = (hit: OpenLibrarySearchHit) => {
    setTitle(hit.title);
    setAuthor(hit.author === "Unknown" ? "" : hit.author);
    setPages(hit.pages ? `${hit.pages}` : "");
    setCoverUrl(hit.coverUrl);
    setSourceYear(hit.firstPublishYear);
  };

  const selectOwnership = (next: Ownership | "") => {
    setOpenPicker(null);
    setOwnership(next);
    if (hasLoan(next === "" ? undefined : next)) {
      // Brand-new loan: today is the sensible default date.
      // Handler-only (called from the ownership pick onClick).
      // eslint-disable-next-line react-hooks/purity
      if (!loanDate) setLoanDate(toDateInputValue(Date.now()));
    } else {
      setLoanName("");
      setLoanDate("");
      setLoanReturnBy("");
    }
  };

  const save = async () => {
    if (!canSave) return;
    const totalPages = Math.max(0, parseInt(pages.replace(/[^0-9]/g, ""), 10) || 0);
    const isLoan = hasLoan(ownership === "" ? undefined : ownership);
    const name = loanName.trim();
    const created = await addBook({
      title,
      author,
      status,
      ownership: ownership === "" ? undefined : ownership,
      loanName: isLoan && name !== "" ? name : undefined,
      loanDate: isLoan ? fromDateInputValue(loanDate) : undefined,
      loanReturnBy: isLoan ? fromDateInputValue(loanReturnBy) : undefined,
      genre,
      totalPages,
      coverUrl: coverUrl ?? undefined,
      publishYear: sourceYear,
      kind: attached ? "ebook" : "physical",
      localFileId: attached?.id,
    });
    // Warm the on-device cover cache so the library shows the real cover
    // immediately; the library would lazily fetch it on first render anyway.
    if (coverUrl) void ensureLocalCover(coverUrl);
    // Reflowable files rarely carry a page count, so quietly enrich it in
    // the background — the shelf updates when Open Library answers.
    if (attached && attached.kind !== "pdf" && totalPages === 0) {
      void (async () => {
        try {
          const hits = await searchLibraryBooks(`${created.title} ${created.author}`.trim());
          const found = hits[0]?.pages;
          if (found && found > 0) await updateBook(created.id, { totalPages: found });
        } catch {
          // Best-effort only — the user can always set pages by hand.
        }
      })();
    }
    router.push("/library");
  };

  const pickEbookFile = async (file: File) => {
    setEbookBusy(true);
    setEbookError(null);
    setEbookStage("Reading file…");
    try {
      // Dynamic import: the parse libraries stay out of this page's bundle
      // until the user actually attaches a file.
      const { importLocalFile } = await import("@/lib/localbooks/import");
      const meta = await importLocalFile(file, (stage) => setEbookStage(stage));
      setAttached({ id: meta.id, kind: meta.kind, filename: meta.filename });
      // Prefill empty fields from the file's own metadata — keep typed input.
      if (!title.trim() && meta.title) setTitle(meta.title);
      if (!author.trim() && meta.author) setAuthor(meta.author);
      if (!pages.trim() && meta.pageCount) setPages(`${meta.pageCount}`);
    } catch (e) {
      setEbookError(e instanceof Error ? e.message : "Couldn't read that file.");
    } finally {
      setEbookBusy(false);
      setEbookStage("");
    }
  };

  const openEbookPicker = () => {
    setEbookError(null);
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
          if (first) await pickEbookFile(await first.getFile());
        })
        .catch(() => {
          // User cancelled the picker — stay quiet.
        });
    } else {
      // Firefox / Safari / mobile: plain file input instead.
      fileInputRef.current?.click();
    }
  };

  const detachEbook = async () => {
    if (!attached) return;
    const id = attached.id;
    setAttached(null);
    // Best-effort: the bytes belong to a book that will never exist.
    try {
      const { deleteLocalBookFiles } = await import("@/lib/localbooks/files");
      await deleteLocalBookFiles(id);
      const { removeLocalBook } = await import("@/lib/localbooks/store");
      removeLocalBook(id);
    } catch {
      // Detach still stands — orphaned bytes are harmless.
    }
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
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <div className="relative mx-auto min-h-dvh w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
        <main>
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/home" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900 md:text-[24px]">
              Add Book
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <div className="mt-5 md:mt-8 md:grid md:grid-cols-12 md:items-start md:gap-8">
            <div className="md:sticky md:top-8 md:col-span-5">
              <div className="flex items-center gap-2">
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

              <div className="mt-3">
                {attached ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-forest-500 bg-card px-4 py-3">
                    <span className="shrink-0 rounded-full bg-cream-100 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-ink-900">
                      {attached.kind.toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-ink-900">
                        {attached.filename}
                      </p>
                      <p className="text-[12.5px] text-ink-600">
                        Ebook attached — saving creates a book you can read here.
                      </p>
                    </div>
                    <button
                      onClick={() => void detachEbook()}
                      aria-label="Remove attached ebook"
                      title="Remove attached ebook"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-900"
                    >
                      <X className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={openEbookPicker}
                    disabled={ebookBusy}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-card px-4 py-3.5 text-[14px] font-medium text-ink-600 transition-colors hover:border-forest-500 hover:text-ink-900 disabled:opacity-60"
                  >
                    {ebookBusy ? (
                      <>
                        <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                        {ebookStage || "Reading file…"}
                      </>
                    ) : (
                      <span className="flex flex-col items-center gap-1 leading-snug">
                        <FileUp className="h-5 w-5" strokeWidth={2} />
                        <span>Attach ebook file</span>
                        <span className="text-[12px] font-normal text-ink-400">
                          EPUB · PDF · MOBI · AZW · AZW3 · FB2 · TXT
                        </span>
                      </span>
                    )}
                  </button>
                )}
                {ebookError ? (
                  <p className="mt-2 text-[12.5px] text-[#a33b2e] dark:text-[#e08a7d]" role="alert">
                    {ebookError}
                  </p>
                ) : null}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".epub,.pdf,.mobi,.azw,.azw3,.fb2,.txt,application/epub+zip,application/pdf"
                  className="hidden"
                  aria-hidden
                  tabIndex={-1}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void pickEbookFile(file);
                  }}
                />
              </div>

              <div className="mt-5 hidden md:block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                  Cover preview <span className="font-normal text-ink-400">(optional)</span>
                </span>
                <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4">
                  {isRemoteCover ? (
                    <span className="block h-[96px] w-[68px] shrink-0 overflow-hidden rounded-[8px] border border-line">
                      <Image
                        src={coverProxyUrl(coverUrl as string)}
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
            </div>

            <div className="mt-6 md:col-span-7 md:mt-0">
              <h2 className="font-serif-display text-[16px] font-semibold text-ink-900 md:text-[18px]">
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

            <div className="md:hidden">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                Cover <span className="font-normal text-ink-400">(optional)</span>
              </span>
              <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-3.5">
                {isRemoteCover ? (
                  <span className="block h-[96px] w-[68px] shrink-0 overflow-hidden rounded-[8px] border border-line">
                    <Image
                      src={coverProxyUrl(coverUrl as string)}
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
              <div>
                <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                  Reading
                </span>
                <div className="relative">
                  <button
                    ref={readingAnchorRef}
                    onClick={() => setOpenPicker((v) => (v === "reading" ? null : "reading"))}
                    aria-expanded={openPicker === "reading"}
                    aria-haspopup="listbox"
                    aria-label="Reading status"
                    className="flex w-full items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-[14px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
                  >
                    <CircleCheck className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2} />
                    <span className="flex-1 truncate text-left">{STATUS_LABEL[status]}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${openPicker === "reading" ? "rotate-180" : ""}`} strokeWidth={2} />
                  </button>

                  {openPicker === "reading" ? (
                    <>
                      <DismissBackdrop onClose={() => setOpenPicker(null)} />
                      <ul
                        ref={readingMenuRef}
                        role="listbox"
                        aria-label="Reading status"
                        className={`absolute left-0 z-10 w-52 overflow-hidden rounded-2xl border border-line bg-card py-1.5 ${
                          readingUp ? "bottom-full mb-2" : "top-full mt-2"
                        }`}
                        style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
                      >
                        {READING_PICK_OPTIONS.map(({ key, icon: Icon }) => {
                          const selected = key === status;
                          return (
                            <li key={key}>
                              <button
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                  setStatus(key);
                                  setOpenPicker(null);
                                }}
                                className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] transition-colors ${
                                  selected ? "bg-cream-100 font-semibold text-ink-900" : "text-ink-600 hover:bg-cream-100"
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                                <span className="flex-1">{STATUS_LABEL[key]}</span>
                                {selected ? <Check className="h-4 w-4 text-forest-600" strokeWidth={2.2} /> : null}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  ) : null}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                  Ownership
                </span>
                <div className="relative">
                  <button
                    ref={ownershipAnchorRef}
                    onClick={() => setOpenPicker((v) => (v === "ownership" ? null : "ownership"))}
                    aria-expanded={openPicker === "ownership"}
                    aria-haspopup="listbox"
                    aria-label="Ownership"
                    className="flex w-full items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-[14px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
                  >
                    <Package className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2} />
                    <span className="flex-1 truncate text-left">
                      {ownership === "" ? "Neither" : OWNERSHIP_LABEL[ownership]}
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${openPicker === "ownership" ? "rotate-180" : ""}`} strokeWidth={2} />
                  </button>

                  {openPicker === "ownership" ? (
                    <>
                      <DismissBackdrop onClose={() => setOpenPicker(null)} />
                      <ul
                        ref={ownershipMenuRef}
                        role="listbox"
                        aria-label="Ownership"
                        className={`absolute right-0 z-10 w-52 overflow-hidden rounded-2xl border border-line bg-card py-1.5 ${
                          ownershipUp ? "bottom-full mb-2" : "top-full mt-2"
                        }`}
                        style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
                      >
                        {OWNERSHIP_PICK_OPTIONS.map(({ key, icon: Icon }) => {
                          const selected = key === ownership;
                          const label = key === "" ? "Neither" : OWNERSHIP_LABEL[key];
                          return (
                            <li key={label}>
                              <button
                                role="option"
                                aria-selected={selected}
                                onClick={() => selectOwnership(key)}
                                className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] transition-colors ${
                                  selected ? "bg-cream-100 font-semibold text-ink-900" : "text-ink-600 hover:bg-cream-100"
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                                <span className="flex-1">{label}</span>
                                {selected ? <Check className="h-4 w-4 text-forest-600" strokeWidth={2.2} /> : null}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            {hasLoan(ownership === "" ? undefined : ownership) ? (
              <div className="rounded-2xl border border-line bg-card p-3.5">
                <p className="text-[13px] font-medium text-ink-900">
                  {ownership === "lent" ? "Who did you lend it to?" : "Who lent it to you?"}
                </p>
                <div className="mt-2.5 flex flex-col gap-3">
                  <Field label={ownership === "lent" ? "Lent to" : "Borrowed from"}>
                    <input
                      value={loanName}
                      onChange={(e) => setLoanName(e.target.value)}
                      placeholder="Name"
                      aria-label={ownership === "lent" ? "Lent to" : "Borrowed from"}
                      autoComplete="off"
                      className={inputCls}
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Date">
                      <input
                        type="date"
                        value={loanDate}
                        onChange={(e) => setLoanDate(e.target.value)}
                        aria-label="Loan date"
                        className={inputCls}
                      />
                    </Field>
                    <Field label="Return by">
                      <input
                        type="date"
                        value={loanReturnBy}
                        onChange={(e) => setLoanReturnBy(e.target.value)}
                        aria-label="Return by date (optional)"
                        className={inputCls}
                      />
                    </Field>
                  </div>
                </div>
              </div>
            ) : null}

            {!canSave ? (
              <p className="flex items-center gap-1.5 text-[12.5px] text-ink-400">
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Give your book a title to save it.
              </p>
            ) : null}
            {duplicates.length > 0 ? (
              <div
                role="status"
                className="rounded-2xl border border-[#d8c49a] bg-[#faf4e6] px-4 py-3.5 dark:border-[#6b5d3f] dark:bg-[#2e2a20]"
              >
                <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-900">
                  <TriangleAlert className="h-4 w-4 shrink-0 text-[#9a7a2e] dark:text-[#d3b25f]" strokeWidth={2} />
                  {duplicates.length === 1
                    ? "This book may already be on your shelf"
                    : "These books may already be on your shelf"}
                </p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {duplicates.slice(0, 3).map((d) => (
                    <li key={d.id} className="text-[13px] text-ink-600">
                      <Link
                        href={`/book/${d.id}`}
                        className="font-medium text-forest-700 hover:text-forest-800 hover:underline dark:text-[#9db8a1]"
                      >
                        {d.title}
                      </Link>
                      {d.author ? <span> · {d.author}</span> : null}
                      <span className="text-ink-400"> · {STATUS_LABEL[d.status]}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12.5px] text-ink-400">
                  Tap a title to open it, or save anyway if this is a different edition.
                </p>
              </div>
            ) : null}
            <button
              onClick={save}
              disabled={!canSave}
              className="flex h-12 w-full items-center justify-center rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save Book
            </button>
          </div>
            </div>
          </div>
        </main>
      </div>

      {scannerOpen ? (
        <BarcodeScanner onDetected={handleScanned} onClose={() => setScannerOpen(false)} />
      ) : null}

      <BottomNav desktopOnly />
    </div>
  );
}
