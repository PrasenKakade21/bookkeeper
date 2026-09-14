/**
 * Shared shapes + CSV plumbing for library imports (Goodreads / StoryGraph).
 * Parsing is fully client-side: the file never leaves the device.
 */

import Papa from "papaparse";
import type { BookStatus, Ownership } from "@/data/books";

export type ImportSource = "goodreads" | "storygraph";

export const IMPORT_SOURCE_LABEL: Record<ImportSource, string> = {
  goodreads: "Goodreads",
  storygraph: "StoryGraph",
};

/** One row that survived parsing and is ready to become a Book. */
export interface ImportCandidate {
  title: string;
  author: string;
  status: BookStatus;
  ownership?: Ownership;
  totalPages: number;
  publishYear?: number | null;
  /** 0-based finish month. The finish *year* has no home in the schema. */
  finishedMonth?: number;
  /** Epoch ms of "Date Added" when the export carries it (drives ordering). */
  addedAtMs?: number;
  /** Transient only — used for enrichment matching, never stored. */
  isbn?: string;
}

export interface ImportSkipped {
  title: string;
  author: string;
  reason: string;
}

export interface ImportParseResult {
  source: ImportSource;
  candidates: ImportCandidate[];
  skipped: ImportSkipped[];
}

type Row = Record<string, string>;

function cell(row: Row, key: string): string {
  return (row[key] ?? "").trim();
}

function toInt(v: string): number {
  const n = parseInt(v.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Accepts the two date spellings the exports use (Goodreads YYYY/MM/DD,
 * StoryGraph YYYY/MM/DD and YYYY-MM-DD). Returns epoch ms, or undefined.
 */
export function parseExportDate(v: string): number | undefined {
  const m = v.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!m) return undefined;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(ms) ? ms : undefined;
}

/** 0-based month from an export date string, or undefined. */
export function monthFromExportDate(v: string): number | undefined {
  const ms = parseExportDate(v);
  if (ms == null) return undefined;
  return new Date(ms).getUTCMonth();
}

function parseRows(text: string): { rows: Row[]; fields: string[] } {
  const parsed = Papa.parse<Row>(text, { header: true, skipEmptyLines: true });
  if (parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
    throw new Error("Couldn't read that CSV — is it a valid export file?");
  }
  return { rows: parsed.data ?? [], fields: parsed.meta.fields ?? [] };
}

/**
 * Detects the export source from header names and delegates. Throws a
 * plain-language error when the file matches neither format.
 */
export async function parseLibraryCsv(file: File): Promise<ImportParseResult> {
  const text = await file.text();
  const { rows, fields } = parseRows(text);
  const has = (name: string) => fields.some((f) => f.trim() === name);
  if (has("Exclusive Shelf")) {
    const { parseGoodreadsRows } = await import("./goodreads");
    return { source: "goodreads", ...parseGoodreadsRows(rows) };
  }
  if (has("Read Status")) {
    const { parseStoryGraphRows } = await import("./storygraph");
    return { source: "storygraph", ...parseStoryGraphRows(rows) };
  }
  throw new Error(
    "Couldn't recognize this file — export your library from Goodreads (My Books → Import and export) or StoryGraph (Profile → Export) and try that CSV.",
  );
}

/** Shared row helpers (kept here so both format parsers stay thin). */
export const csvHelpers = { cell, toInt };
