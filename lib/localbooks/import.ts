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

export const ACCEPTED_EXTENSIONS = [".epub", ".pdf"] as const;

const MAX_BYTES = 300_000_000; // 300 MB sanity cap per file.

function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ").trim();
  return base || filename;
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
  if (lower.endsWith(".epub")) return "epub";
  if (lower.endsWith(".pdf")) return "pdf";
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
    throw new Error(`"${file.name}" doesn't look like an EPUB or PDF.`);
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
    } else {
      const extracted = await extractPdfMeta(bytes);
      meta = {
        ...meta,
        title: extracted.title ?? fallbackTitle,
        author: extracted.author,
        pageCount: extracted.pageCount,
      };
    }
  } catch {
    // Keep the filename-based entry — the reader will surface parse errors.
  }

  saveLocalBook(meta);
  return meta;
}
