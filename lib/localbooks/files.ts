/**
 * OPFS byte storage for local books. Browser-only.
 *
 * Layout inside the origin private file system (separate from the SQLite
 * worker's files, so the two never contend):
 *
 *   local-books/<id>.bin    the imported EPUB/PDF bytes
 *   local-books/<id>.cover   extracted cover image bytes (optional)
 *
 * Callers get Blob/object URLs for rendering; bytes are never held in
 * memory longer than needed.
 */

import type { LocalBookKind } from "./types";

const DIR_NAME = "local-books";

async function getDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(DIR_NAME, { create: true });
}

function bookName(id: string): string {
  return `${id}.bin`;
}

function coverName(id: string): string {
  return `${id}.cover`;
}

/** Ask the browser to persist site storage (avoids best-effort eviction). */
export async function ensurePersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    // Best effort — reading still works without it.
  }
}

/** Copy into a fixed ArrayBuffer so OPFS/Blob accept the bytes. */
function toFixedBuffer(bytes: Uint8Array<ArrayBufferLike>): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0) {
    const fixed = bytes as Uint8Array<ArrayBuffer>;
    return fixed;
  }
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

export async function writeLocalBookFile(id: string, bytes: Uint8Array<ArrayBufferLike>): Promise<void> {
  const dir = await getDir();
  const handle = await dir.getFileHandle(bookName(id), { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(toFixedBuffer(bytes));
  } finally {
    await writable.close();
  }
}

export async function writeLocalBookCover(id: string, bytes: Uint8Array<ArrayBufferLike>): Promise<void> {
  const dir = await getDir();
  const handle = await dir.getFileHandle(coverName(id), { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(toFixedBuffer(bytes));
  } finally {
    await writable.close();
  }
}

async function readFile(dir: FileSystemDirectoryHandle, name: string): Promise<File> {
  const handle = await dir.getFileHandle(name);
  return handle.getFile();
}

/** Raw bytes of the imported book. Throws when missing. */
export async function readLocalBookBytes(id: string): Promise<Uint8Array<ArrayBuffer>> {
  const file = await readFile(await getDir(), bookName(id));
  return new Uint8Array(await file.arrayBuffer());
}

export function mimeForKind(kind: LocalBookKind): string {
  switch (kind) {
    case "pdf":
      return "application/pdf";
    case "mobi":
      return "application/x-mobipocket-ebook";
    case "fb2":
      return "application/x-fictionbook+xml";
    case "txt":
      return "text/plain";
    case "epub":
    default:
      return "application/epub+zip";
  }
}

/** Blob URL for the book bytes (revoke with `revokeLocalUrl` when done). */
export async function localBookUrl(id: string, kind: LocalBookKind): Promise<string> {
  const bytes = toFixedBuffer(await readLocalBookBytes(id));
  const blob = new Blob([bytes.buffer], { type: mimeForKind(kind) });
  return URL.createObjectURL(blob);
}

/** Blob URL for the extracted cover, or null when there is none. */
export async function localBookCoverUrl(id: string): Promise<string | null> {
  try {
    const file = await readFile(await getDir(), coverName(id));
    return URL.createObjectURL(file);
  } catch {
    return null;
  }
}

export function revokeLocalUrl(url: string | null | undefined): void {
  if (url) URL.revokeObjectURL(url);
}

/** Remove every OPFS file belonging to a local book. Never throws. */
export async function deleteLocalBookFiles(id: string): Promise<void> {
  try {
    const dir = await getDir();
    for (const name of [bookName(id), coverName(id)]) {
      try {
        await dir.removeEntry(name);
      } catch {
        // Missing file — nothing to do.
      }
    }
  } catch {
    // OPFS unavailable — nothing to clean.
  }
}
