/**
 * Local-books shelf metadata (the "add local books" feature).
 *
 * Fully isolated from the main library: metadata lives in localStorage under
 * its own key, file bytes live in their own OPFS directory, and nothing here
 * is ever synced, backed up, or mixed into the books table. Deleting the app
 * data or clearing site storage removes these books.
 */

export type LocalBookKind = "epub" | "pdf" | "mobi" | "fb2" | "txt";

export interface LocalBookMeta {
  /** Stable id; also the OPFS file stem (`<id>.bin`, `<id>.cover`). */
  id: string;
  kind: LocalBookKind;
  /** Original file name, e.g. "dune.epub". */
  filename: string;
  title: string;
  author: string | null;
  size: number;
  addedAt: number;
  /** PDF page count; null for reflowable kinds (paginated at render time). */
  pageCount: number | null;
  /** Whether a cover image was extracted into OPFS. */
  hasCover: boolean;
  /**
   * Reading position. EPUB: CFI string. PDF: page number as a string.
   * Foliate kinds (mobi/fb2): 0-1 fraction as a string. TXT: scroll
   * fraction as a string. Null when never opened.
   */
  position: string | null;
  lastOpened: number | null;
}
