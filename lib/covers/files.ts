/**
 * OPFS byte storage for Open Library cover images. Browser-only.
 *
 * Layout inside the origin private file system (separate from the SQLite
 * worker's files and from `local-books/`, so nothing contends):
 *
 *   covers/<sha256(url)>.bin    raw image bytes (mime lives in SQLite)
 *
 * SQLite keeps only the `cover_files` index (file name, mime, size, LRU
 * stamp) — multi-MB base64 blobs never touch the worker postMessage
 * channel. The string data-URL API is preserved at the repository
 * boundary, so the in-memory cache in lib/covers.ts and the <img> render
 * path are unchanged.
 */

const DIR_NAME = "covers";

async function getDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(DIR_NAME, { create: true });
}

/** OPFS file name for a cover URL — sha256 hex, with an FNV fallback. */
export async function coverFileName(url: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url));
    return (
      [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") +
      ".bin"
    );
  } catch {
    // Non-secure contexts have no crypto.subtle — a keyed FNV hash is
    // plenty for a cache file name.
    let h = 0x811c9dc5;
    for (let i = 0; i < url.length; i++) {
      h ^= url.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return `fb-${(h >>> 0).toString(16)}-${url.length}.bin`;
  }
}

export interface ParsedDataUrl {
  mime: string;
  bytes: Uint8Array<ArrayBuffer>;
}

/** Split a `data:<mime>;base64,<payload>` URL. Null for anything else. */
export function parseDataUrl(dataUrl: string): ParsedDataUrl | null {
  const m = /^data:([^;,]+)?;base64,([\s\S]*)$/.exec(dataUrl);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    const bytes = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { mime: m[1] || "application/octet-stream", bytes };
  } catch {
    return null;
  }
}

/** Rebuild the data URL renderers expect from raw bytes. */
export function coverDataUrl(mime: string, bytes: Uint8Array<ArrayBufferLike>): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

/** Copy into a fixed ArrayBuffer so OPFS accepts the bytes. */
function toFixedBuffer(bytes: Uint8Array<ArrayBufferLike>): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0) {
    return bytes as Uint8Array<ArrayBuffer>;
  }
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

export async function writeCoverFile(
  name: string,
  bytes: Uint8Array<ArrayBufferLike>,
): Promise<void> {
  const dir = await getDir();
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(toFixedBuffer(bytes));
  } finally {
    await writable.close();
  }
}

/** Raw image bytes. Throws when the file is missing (orphaned index row). */
export async function readCoverBytes(name: string): Promise<Uint8Array<ArrayBuffer>> {
  const dir = await getDir();
  const handle = await dir.getFileHandle(name);
  return new Uint8Array(await (await handle.getFile()).arrayBuffer());
}

/** Delete one cover file. Never throws (missing file = nothing to do). */
export async function deleteCoverFile(name: string): Promise<void> {
  try {
    await (await getDir()).removeEntry(name);
  } catch {
    // Missing file or unavailable OPFS — nothing to clean.
  }
}

/**
 * Display-size compression for cover art. Covers render at a few hundred
 * pixels, so anything bigger is capped at the longest edge and re-encoded
 * as JPEG (white-matted — book art is effectively opaque). Never upscales,
 * never returns more bytes than the input, and never throws: anything it
 * can't handle (small files, undecodable sources, no DOM) passes through
 * untouched.
 */
const COVER_MAX_EDGE = 800;
const COVER_JPEG_QUALITY = 0.85;
const COVER_COMPRESS_SKIP_BYTES = 150 * 1024;

export async function maybeCompressDataUrl(dataUrl: string): Promise<string> {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed || parsed.bytes.byteLength < COVER_COMPRESS_SKIP_BYTES) return dataUrl;
  try {
    const blob = new Blob([toFixedBuffer(parsed.bytes)], { type: parsed.mime });
    const bitmap = await createImageBitmap(blob);
    try {
      const scale = Math.min(1, COVER_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return dataUrl;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      const out: Blob | null = await new Promise((res) =>
        canvas.toBlob(res, "image/jpeg", COVER_JPEG_QUALITY),
      );
      if (!out) return dataUrl;
      const outBytes = new Uint8Array(await out.arrayBuffer());
      if (outBytes.byteLength >= parsed.bytes.byteLength) return dataUrl;
      return coverDataUrl("image/jpeg", outBytes);
    } finally {
      bitmap.close();
    }
  } catch {
    return dataUrl;
  }
}
