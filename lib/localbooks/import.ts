/**
 * Import pipeline: picked File -> sniffed kind -> OPFS bytes -> extracted
 * metadata -> shelf entry. Browser-only; heavy parsers are dynamically
 * imported so the shelf page never pays for them until an import happens.
 */

import {
  ensurePersistentStorage,
  writeLocalBookCover,
  writeLocalBookFile,
} from "./files";
import { saveLocalBook } from "./store";
import type { LocalBookKind, LocalBookMeta } from "./types";

export const ACCEPTED_EXTENSIONS = [".epub", ".pdf", ".mobi", ".azw", ".azw3", ".fb2", ".txt"] as const;

const MAX_BYTES = 300_000_000; // 300 MB sanity cap per file.

function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ").trim();
  return base || filename;
}

/** True when the sample is plausibly plain text (valid UTF-8, no NULs). */
function looksLikeText(bytes: Uint8Array<ArrayBufferLike>): boolean {
  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  if (sample.length === 0 || sample.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(sample);
    return true;
  } catch {
    return false;
  }
}

function sniffKind(bytes: Uint8Array<ArrayBufferLike>, filename: string): LocalBookKind | null {
  const lower = filename.toLowerCase();
  // Magic bytes first (reliable), extension as fallback.
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return "epub"; // ZIP container.
  }
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "pdf"; // %PDF.
  }
  // PalmDB "BOOKMOBI" marker at offset 60 (MOBI / AZW / AZW3).
  if (
    bytes.length >= 68 &&
    bytes[60] === 0x42 && bytes[61] === 0x4f && bytes[62] === 0x4f && bytes[63] === 0x4b &&
    bytes[64] === 0x4d && bytes[65] === 0x4f && bytes[66] === 0x42 && bytes[67] === 0x49
  ) {
    return "mobi";
  }
  // FictionBook 2 is XML with a <FictionBook> root. (Zipped .fbz is NOT
  // accepted: its PK magic sniffs as an EPUB container, and we ship no
  // unzipper — unzipping is one OS-native step to a plain .fb2.)
  if (bytes.length >= 5 && bytes[0] === 0x3c && bytes[1] === 0x3f && bytes[2] === 0x78 && bytes[3] === 0x6d && bytes[4] === 0x6c) {
    try {
      const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 2048)));
      if (head.includes("FictionBook")) return "fb2";
    } catch {
      // Not decodable XML — fall through to extension checks.
    }
  }
  if (lower.endsWith(".epub")) return "epub";
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".mobi") || lower.endsWith(".azw") || lower.endsWith(".azw3")) return "mobi";
  if (lower.endsWith(".fb2")) return "fb2";
  if (lower.endsWith(".txt")) return "txt";
  // Extension-less plain text dumps.
  if (looksLikeText(bytes)) return "txt";
  return null;
}

interface EpubMetadata {
  title?: string;
  creator?: string;
}

async function extractEpubMeta(
  id: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<{ title: string | null; author: string | null; hasCover: boolean }> {
  const { default: ePub } = await import("epubjs");
  const book = ePub(bytes.buffer as ArrayBuffer);
  try {
    const metadata = (await book.loaded.metadata) as EpubMetadata;
    let hasCover = false;
    try {
      const coverUrl = await book.coverUrl();
      if (coverUrl) {
        const res = await fetch(coverUrl);
        const blob = await res.blob();
        if (blob.size > 0) {
          await writeLocalBookCover(id, new Uint8Array(await blob.arrayBuffer()));
          hasCover = true;
        }
      }
    } catch {
      // Cover is optional — metadata still stands.
    } finally {
      // epubjs coverUrl() hands back a blob URL it owns; release our ref.
      // (Book keeps no reference after blob read above.)
    }
    return {
      title: metadata.title?.trim() || null,
      author: metadata.creator?.trim() || null,
      hasCover,
    };
  } finally {
    book.destroy();
  }
}

interface FoliateLikeMetadata {
  title?: unknown;
  creator?: unknown;
  author?: unknown;
}

function textField(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Metadata (+cover) for Kindle (mobi/azw/azw3) and FB2 via foliate-js.
 * Throws a guidance error when the file can't be parsed — most commonly
 * Kindle DRM or the newer KFX format, neither of which can be read here.
 */
async function extractFoliateMeta(
  id: string,
  bytes: Uint8Array<ArrayBuffer>,
  filename: string,
  mime: string,
): Promise<{ title: string | null; author: string | null; hasCover: boolean }> {
  const { makeBook } = await import("foliate-js/view.js");
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  let book: { metadata: FoliateLikeMetadata; getCover(): Promise<Blob | null>; close?(): void | Promise<void> };
  try {
    book = await makeBook(blob);
  } catch {
    throw new Error(
      `"${filename}" couldn't be opened — it may be protected with Kindle DRM or in the newer KFX format, which can't be read here. Convert it to EPUB (e.g. with Calibre) and import that instead.`,
    );
  }
  try {
    const metadata = book.metadata ?? {};
    let hasCover = false;
    try {
      const cover = await book.getCover();
      if (cover && cover.size > 0) {
        await writeLocalBookCover(id, new Uint8Array(await cover.arrayBuffer()));
        hasCover = true;
      }
    } catch {
      // Cover is optional — metadata still stands.
    }
    return {
      title: textField(metadata.title),
      author: textField(metadata.creator) ?? textField(metadata.author),
      hasCover,
    };
  } finally {
    try {
      await book.close?.();
    } catch {
      // Ignore teardown errors.
    }
  }
}

async function extractPdfMeta(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<{ title: string | null; author: string | null; pageCount: number | null }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const loadingTask = pdfjs.getDocument({ data: bytes });
  const doc = await loadingTask.promise;
  try {
    const pageCount = doc.numPages;
    let title: string | null = null;
    let author: string | null = null;
    try {
      const info = await doc.getMetadata();
      const raw = info.info as Record<string, unknown> | undefined;
      if (raw) {
        if (typeof raw.Title === "string" && raw.Title.trim()) title = raw.Title.trim();
        if (typeof raw.Author === "string" && raw.Author.trim()) author = raw.Author.trim();
      }
    } catch {
      // Metadata is optional — page count still stands.
    }
    return { title, author, pageCount };
  } finally {
    // Teardown lives on the loading task in pdfjs-dist v6.
    await loadingTask.destroy();
  }
}

/**
 * Validate + store a user-picked file and register it on the shelf.
 * `onStage` reports human-readable progress (for a loading indicator).
 * Throws an Error with a human-readable message on failure.
 */
export async function importLocalFile(
  file: File,
  onStage?: (message: string) => void,
): Promise<LocalBookMeta> {
  if (file.size === 0) throw new Error(`"${file.name}" is empty.`);
  if (file.size > MAX_BYTES) {
    throw new Error(`"${file.name}" is over 300 MB — too large to keep on-device.`);
  }
  onStage?.("Reading file…");
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const kind = sniffKind(bytes, file.name);
  if (!kind) {
    throw new Error(`"${file.name}" doesn't look like a supported ebook (EPUB, PDF, Kindle, FB2, TXT).`);
  }

  const id = crypto.randomUUID();
  await ensurePersistentStorage();
  onStage?.("Saving to device…");
  await writeLocalBookFile(id, bytes);

  const fallbackTitle = titleFromFilename(file.name);
  let meta: LocalBookMeta = {
    id,
    kind,
    filename: file.name,
    title: fallbackTitle,
    author: null,
    size: file.size,
    addedAt: Date.now(),
    pageCount: null,
    hasCover: false,
    position: null,
    lastOpened: null,
  };

  // Kindle/FB2 parse failures fail the import loudly with DRM/KFX
  // guidance (a stored-but-unreadable entry helps nobody); EPUB/PDF keep
  // the old lenient path where the reader surfaces parse errors.
  if (kind === "mobi" || kind === "fb2") {
    onStage?.("Reading book details…");
    const extracted = await extractFoliateMeta(
      id,
      bytes,
      file.name,
      kind === "mobi" ? "application/x-mobipocket-ebook" : "application/x-fictionbook+xml",
    );
    meta = {
      ...meta,
      title: extracted.title ?? fallbackTitle,
      author: extracted.author,
      hasCover: extracted.hasCover,
    };
    saveLocalBook(meta);
    return meta;
  }

  try {
    onStage?.("Reading book details…");
    if (kind === "epub") {
      const extracted = await extractEpubMeta(id, bytes);
      meta = {
        ...meta,
        title: extracted.title ?? fallbackTitle,
        author: extracted.author,
        hasCover: extracted.hasCover,
      };
    } else if (kind === "pdf") {
      const extracted = await extractPdfMeta(bytes);
      meta = {
        ...meta,
        title: extracted.title ?? fallbackTitle,
        author: extracted.author,
        pageCount: extracted.pageCount,
      };
    }
    // txt: filename-derived title stands, no metadata to extract.
  } catch {
    // Keep the filename-based entry — the reader will surface parse errors.
  }

  saveLocalBook(meta);
  return meta;
}
