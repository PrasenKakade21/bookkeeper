# Bookkeeper

A calm, local-first personal book ledger and ebook reader built with Next.js. Your library lives on your device first, works fully offline as an installable PWA, and syncs privately to the cloud only when you sign in.

## Features

- **Local-first SQLite storage**: Your books, reading sessions, active timer, and lending notes are stored on-device in SQLite (OPFS-backed via `@sqlite.org/sqlite-wasm`) and open instantly offline.
- **Installable offline PWA**: Precached app shell and offline fallback powered by `@serwist/turbopack`.
- **Built-in distraction-free ebook reader**: Import and read local **EPUB**, **PDF**, **Kindle (MOBI / AZW / AZW3)**, **FB2**, and **TXT** files directly in the browser (`foliate-js` + `pdfjs-dist`), with automatic reading progress tracking.
- **Reading sessions & stats**: Live session timer, end-of-session page and minute capture, reading streaks, consistency heatmap, rhythm charts, and genre/book breakdowns.
- **Two-axis shelving & lending**: Track reading status (`Want to Read`, `Reading`, `Read`) independently from ownership (`Owned`, `Want to Buy`, `Lent Out`, `Borrowed`) with loan dates and borrower names.
- **Fast book entry & imports**: Search Open Library, scan physical ISBN barcodes with your camera, or bulk-import Goodreads / StoryGraph CSV exports (parsed entirely client-side) and export/restore JSON backups.
- **Optional cloud sync & auth**: Sign in with email/password or Google via **Litebase Auth** to sync your ledger across devices with batched last-write-wins sync.
- **Responsive desktop & mobile UI**: Persistent desktop sidebar navigation, mobile floating bottom bar, warm light/dark themes with 5 accent colours, and global **`⌘K` / `Ctrl+K` / `/`** quick search across your shelf and pages.

## Architecture

- **Frontend**: Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4.
- **On-device database**: SQLite WASM running in a dedicated Web Worker over OPFS (`lib/db/`), coordinated across multiple browser tabs with a `BroadcastChannel` leader/follower election so only the leader tab holds the OPFS file lock and runs auto-sync. See [`docs/local-storage.md`](docs/local-storage.md) for details.
- **Cloud backend (optional)**: **Litebase** (PostgreSQL + Litebase Auth), connected server-side through the vendored zero-dependency SDK at `vendor/litebase-js` (`"litebase-js": "file:./vendor/litebase-js"`). Session JWTs and rotating refresh tokens are stored in `HttpOnly` cookies by Next.js Route Handlers (`app/api/auth/*`), and sync endpoints (`app/api/push`, `app/api/pull`, `app/api/books/[id]`) execute parameterized PostgreSQL queries and atomic batches.

## Local Development

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Configure environment variables** (optional — the app works fully offline without them):

   Copy `.env.example` to `.env.local` and fill in your Litebase credentials:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   LITEBASE_URL=http://localhost:8088
   LITEBASE_API_KEY=lb_sk_...
   LITEBASE_PROJECT_SLUG=your-project-slug
   ```

3. **Apply the PostgreSQL schema** (required for cloud sync):

   Run `litebase/migrations/0001_ledger.sql` against your Litebase project database to create the `books` and `reading_sessions` tables and indexes.

4. **Start the dev server**:

   ```bash
   npm run dev
   ```

   The `predev` / `prebuild` scripts automatically copy the PDF.js worker (`public/pdf.worker.min.mjs`) and SQLite WASM assets (`public/sqlite/sqlite3.{mjs,wasm}`).

5. **Checks**:

   ```bash
   npx next typegen
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

## Deploying to Vercel

1. Push the repository (including `vendor/litebase-js/`) to Git and import it in Vercel.
2. Add the following server-side environment variables in **Vercel Project → Settings → Environment Variables**:
   - `LITEBASE_URL` — Public HTTPS URL of your Litebase instance.
   - `LITEBASE_API_KEY` — Service-role API key (`lb_sk_...`) for your Litebase project.
   - `LITEBASE_PROJECT_SLUG` — Litebase project slug (required for Google OAuth sign-in).
3. In your Litebase project's Google OAuth configuration, allow your deployed origin's callback URL:
   - `https://<your-vercel-domain>/auth/callback`
4. Apply `litebase/migrations/0001_ledger.sql` to your production Litebase database if you haven't already, then deploy.
