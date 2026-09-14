/**
 * Minimal ambient types for the foliate-js modules we use. The package
 * ships no TypeScript declarations; this covers exactly our surface:
 * makeBook for import-time metadata, and the View custom element driven
 * imperatively (created via document.createElement, never JSX).
 */

declare module "foliate-js/view.js" {
  export interface FoliateMetadata {
    title?: unknown;
    creator?: unknown;
    author?: unknown;
    language?: unknown;
    [key: string]: unknown;
  }

  export interface FoliateTocItem {
    label?: unknown;
    href?: unknown;
    subitems?: FoliateTocItem[];
    [key: string]: unknown;
  }

  export interface FoliateSection {
    id?: unknown;
    [key: string]: unknown;
  }

  export interface FoliateBook {
    metadata: FoliateMetadata;
    toc: FoliateTocItem[];
    sections: FoliateSection[];
    getCover(): Promise<Blob | null>;
    close?(): void | Promise<void>;
  }

  /** Thrown by makeBook for unknown/unreadable containers. */
  export class UnsupportedTypeError extends Error {}

  /** Universal entry: takes a File/Blob, loads only the parser needed. */
  export function makeBook(file: Blob): Promise<FoliateBook>;

  /** Detail payload of the view's "relocate" CustomEvent. */
  export interface FoliateRelocateDetail {
    fraction?: unknown;
    cfi?: unknown;
    tocItem?: { href?: unknown; label?: unknown } | null;
    range?: unknown;
    [key: string]: unknown;
  }

  /** The <foliate-view> custom element (self-registers on module import). */
  export class View extends HTMLElement {
    open(book: FoliateBook | Blob): Promise<void>;
    init(options?: { lastLocation?: unknown }): unknown;
    goTo(target: unknown): unknown;
    goToFraction(fraction: number): unknown;
    prev(): unknown;
    next(): unknown;
    close(): void;
    lastLocation: unknown;
    renderer: {
      setStyles(css: string): void;
    };
  }
}
