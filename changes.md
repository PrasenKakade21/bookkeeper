# Changes

## Automatic sync
- Sync now runs on its own when the app opens, when you return to the tab, and when the network reconnects; failures stay quiet with a 'will retry' note and the manual Sync button remains.
- Live reading timers still stay on the device — only finished books and sessions sync.

## Sync fix
- Fixed the sync 500 by adding the missing ownership, loan, and ebook columns to the cloud books table; the push route now reports a clear message if the cloud schema ever drifts again.

## Network & sync efficiency
- Session checks now read from a signed 15-minute cookie instead of hitting the cloud database on every sync, delete, and profile visit; profile renames still show instantly via a fresh read.
- Search and barcode lookups now reuse in-session cached results, abort superseded requests while typing, and the detail-page Refresh shows 'Up to date' instead of refetching within a day.
- Cover previews on add, edit, and detail pages now load through the cached cover proxy instead of hitting Open Library directly, and sync skips the push step when nothing changed.
- The cloud push now checks parent books in a single query instead of one per session.

## Stats revamp
- The monthly finishes chart now has a 'Books finished per month' heading so it's clear what the bars show.
- The monthly finishes chart now shows the book count above each month's bar (peak month highlighted), replacing the single floating tooltip.
- The rhythm chart now runs Sunday-first, with the peak-day caption using full day names.
- The year view shows all weeks of the year at once, with weeks that haven't happened yet in grey and excluded from drill-down.
- The selected week cube shows its page count in a small label floating just above it.
- The year view shows pages per week as a GitHub-style grid of week cubes (darker green = more pages, dot = finished a book), still tappable to drill into any week.
- Stats now opens with a hero summary (pages read, books finished, change vs the previous period), grouped Volume/Consistency tiles, personal records, a 16-week consistency heatmap, weekday rhythm, per-book breakdown, genre shares, and all-time totals; charts are tappable to drill into any day or week, with finish markers on standout days.

## Edit books
- The edit page now has the same Open Library search as the add page, prefilling title, author, pages, publish year, and cover from a picked result.
- Books can now be edited from the detail page (pencil button): title, author, pages, publish year, genre, and cover, with progress kept inside the book when the page count shrinks.

## Library import (Goodreads / StoryGraph)
- Books showing their typographic cover now offer a "Fetch cover from Open Library" button on the detail page, with retry when no cover is found yet.
- Cover downloads now wait longer (30s upstream timeout) and retry once after a breather instead of giving up for the session; genuinely missing covers fail fast without a retry, and search-result covers use the same on-device cache so picked books arrive with their cover already stored.
- Imports now fetch book covers from Open Library (instant for books with an ISBN, title/author search otherwise, with an opt-out checkbox); dead cover URLs are remembered per session so they don't refetch on every library visit.
- Moved the import entry from the Add page to the Profile options list, since it's a once-or-twice action.
- Added CSV library import: pick a Goodreads or StoryGraph export, preview what will land (with already-on-shelf books flagged), then bulk-import with a progress bar. Ratings, reviews, finish years, and read counts don't transfer and the preview says so; everything arrives as physical books and duplicates are skipped.

## More ebook formats (Kindle, FB2, TXT)
- Ebooks now accept DRM-free Kindle files (.mobi/.azw/.azw3), FictionBook (.fb2), and plain text (.txt) alongside EPUB/PDF, with the same reader chrome, chapter navigation, position resume, and auto-tracked sessions. Protected Kindle files (DRM/KFX) are detected and explain the Calibre-to-EPUB path instead of failing silently.
- The attach button on the Add page stacks every supported format under the label.

## Library ebook filter
- Added an Ebook option to the library's ownership filter for one-tap access to ebook-only shelf.

## Ebook session saving
- Fixed needing two Back presses to reach the library after reading: opening the reader now replaces the details entry, so the round trip leaves a single one.
- Fixed saved ebook sessions looking never-ended: ending no longer triggers a fresh auto-start in the gap before leaving the reader.
- Fixed Back from the book page re-entering the reader after a session: leaving the reader now replaces (not pushes) the history entry.
- Ending an ebook reading session on the same page it started now saves fine (time still counts, position stays put). EPUB sessions show a fixed percent readout instead of a page stepper; only the minutes are editable.

## Ebooks in the main library
- Added a new "ebook" book type: attach an EPUB/PDF while adding a book and it becomes a normal shelf entry with a Read Now button that opens the book, auto-starts a reading session, and ends with the usual session dialog prefilled from where you stopped. Ebooks show an Ebook pill in the library and on details, use the file's own cover when it has one, and deleting the book frees the stored file too. The old separate Local Books shelf is gone; files stay on-device only and can be re-attached if missing.

## Local books (EPUB/PDF reader)
- Added a separate Local Books shelf: import EPUB/PDF files from the device into on-device storage and read them in-app, with position resume. EPUBs open fast (no full-book pre-processing). The reader is all book: no header, just the page plus one slim bottom bar (back, title, chapters/text-size or page/zoom), tap-the-page-edges page turning, and a chapter-tree popup for jumping between chapters. Files never sync or back up; nothing from the main library was touched. The reader fills the full screen height, and changing text size keeps you on the same words instead of jumping pages.

## Library controls
- Added overdue highlighting for lent/borrowed books (red when overdue, amber when due soon), plus an overdue banner on the library page.
- Added sort options on the library page (recently added, title, author, progress, return due) via a button next to the view toggle.
- Kept the two filter dropdowns (reading status, ownership) and placed the sort button beside the view toggle in the same row.

## Add book page
- Added a duplicate warning: when the title/author matches a book already on the shelf, the page shows a warning card with links instead of silently adding a copy.
- Added the missing ownership options (Lent Out, Borrowed) with loan details (who, date, return by), matching the book details page.
- Rebuilt the Reading/Ownership dropdowns as pill pickers matching the book details page (native selects replaced).
- Dropdowns (here and everywhere else) now open upwards when there is no room below, instead of overflowing off the screen.

## Settings
- Added self-serve account deletion with a warning popup confirmation. Deleting removes the cloud account and all synced data; the on-device library stays.

## Privacy
- Wrote the privacy policy page, honestly describing what data the app takes and how it is handled.
- Updated it when self-serve account deletion was added.

## Help & release
- Rebuilt the How to Use page as tabbed, feature-separated guides with visual examples, with special emphasis on reading sessions.
- Bumped the version to 0.6.0 with release notes.

## Explored (no code)
- Cashfree payments: feasible (1–3 days for one-time payments) but going live needs merchant KYC; only worth it for a real premium plan.
- Local books (EPUB/PDF) reader: feasible, starting with EPUB import into on-device storage; works on mobile via file picker fallback.
