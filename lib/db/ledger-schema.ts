/**
 * Server-side ledger tables (Turso). Mirrors the on-device v1 schema in
 * public/sqlite/db-worker.js, namespaced per user by Better-Auth `user.id`.
 *
 * Kept separate from the CLI-generated lib/db/auth-schema.ts so `auth
 * generate` can be re-run without touching ledger tables.
 */

import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const serverBooks = sqliteTable(
  "books",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    author: text("author").notNull().default(""),
    status: text("status").notNull().default("want-to-read"),
    /** "owned" | "want-to-buy" | NULL (neither). Added post-baseline. */
    ownership: text("ownership"),
    /** Loan tracking for lent/borrowed books (v3). */
    loanName: text("loan_name"),
    loanDate: integer("loan_date"),
    loanReturnBy: integer("loan_return_by"),
    /**
     * Ebook support (v5). Turso does NOT auto-migrate: run
     *   ALTER TABLE books ADD COLUMN kind TEXT NOT NULL DEFAULT 'physical';
     *   ALTER TABLE books ADD COLUMN local_file_id TEXT;
     * once on the live database (same manual step as the loan columns).
     */
    kind: text("kind").notNull().default("physical"),
    localFileId: text("local_file_id"),
    genre: text("genre").notNull().default(""),
    totalPages: integer("total_pages").notNull().default(0),
    currentPage: integer("current_page").notNull().default(0),
    addedAt: text("added_at").notNull().default(""),
    addedOrder: real("added_order").notNull().default(0),
    finishedMonth: integer("finished_month"),
    coverUrl: text("cover_url"),
    publishYear: integer("publish_year"),
    details: text("details"),
    cover: text("cover").notNull().default("{}"),
    /** epoch ms — the last-write-wins clock shared with the client. */
    updatedAt: integer("updated_at").notNull(),
    /** epoch ms when soft-deleted; NULL = live. */
    deletedAt: integer("deleted_at"),
  },
  (table) => [
    index("idx_books_user_updated").on(table.userId, table.updatedAt),
    index("idx_books_user_status").on(table.userId, table.status),
  ],
);

export const serverSessions = sqliteTable(
  "reading_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    bookId: text("book_id")
      .notNull()
      .references(() => serverBooks.id, { onDelete: "cascade" }),
    fromPage: integer("from_page").notNull().default(0),
    toPage: integer("to_page").notNull().default(0),
    pages: integer("pages").notNull().default(0),
    minutes: real("minutes").notNull().default(0),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (table) => [
    index("idx_sessions_user_book").on(table.userId, table.bookId),
    index("idx_sessions_user_updated").on(table.userId, table.updatedAt),
  ],
);
