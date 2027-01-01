-- Bookkeeper cloud sync ledger schema for Litebase (PostgreSQL).
-- Apply once to your Litebase project database before enabling cloud sync.

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'want-to-read',
  ownership TEXT,
  loan_name TEXT,
  loan_date BIGINT,
  loan_return_by BIGINT,
  kind TEXT NOT NULL DEFAULT 'physical',
  local_file_id TEXT,
  genre TEXT NOT NULL DEFAULT '',
  total_pages INTEGER NOT NULL DEFAULT 0,
  current_page INTEGER NOT NULL DEFAULT 0,
  added_at TEXT NOT NULL DEFAULT '',
  added_order DOUBLE PRECISION NOT NULL DEFAULT 0,
  finished_month INTEGER,
  cover_url TEXT,
  publish_year INTEGER,
  details TEXT,
  cover TEXT NOT NULL DEFAULT '{}',
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT
);

CREATE INDEX IF NOT EXISTS idx_books_user_updated ON books (user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_books_user_status ON books (user_id, status);

CREATE TABLE IF NOT EXISTS reading_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  from_page INTEGER NOT NULL DEFAULT 0,
  to_page INTEGER NOT NULL DEFAULT 0,
  pages INTEGER NOT NULL DEFAULT 0,
  minutes DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_book ON reading_sessions (user_id, book_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_updated ON reading_sessions (user_id, updated_at);
