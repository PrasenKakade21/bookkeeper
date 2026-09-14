# Changes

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
