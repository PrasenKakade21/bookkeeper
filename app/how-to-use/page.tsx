"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  Check,
  ChevronRight,
  CirclePlay,
  CloudUpload,
  LibraryBig,
  OctagonX,
  Plus,
  Search,
  Sparkles,
  Timer,
  Users,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import BottomNav from "@/components/BottomNav";
import { OwnershipPill, StatusPill } from "@/components/BookListRow";

type TabId = "add" | "shelve" | "sessions" | "lending" | "sync";

const TABS: { id: TabId; label: string; icon: typeof Plus }[] = [
  { id: "add", label: "Add books", icon: Plus },
  { id: "shelve", label: "Shelve & track", icon: LibraryBig },
  { id: "sessions", label: "Reading sessions", icon: Timer },
  { id: "lending", label: "Lending", icon: Users },
  { id: "sync", label: "Sync & backup", icon: CloudUpload },
];

const cardShadow = { boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" } as const;

function Step({
  n,
  title,
  children,
  visual,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
  visual?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <span
        aria-hidden
        className="font-serif-display mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-600 text-[12px] font-semibold tabular-nums text-cream-50"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-semibold text-ink-900">{title}</h3>
        <div className="mt-1 text-[13px] leading-relaxed text-ink-600">{children}</div>
        {visual ? <div className="mt-2.5">{visual}</div> : null}
      </div>
    </div>
  );
}

/* ---- Replica UI fragments (visual helpers, not interactive) ---- */

function PlusButtonMock() {
  return (
    <div
      aria-hidden
      className="flex items-center gap-2.5 rounded-2xl border border-line bg-cream-50 px-3 py-2.5"
    >
      <span
        className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-600 text-cream-50"
        style={{ boxShadow: "0 8px 20px -10px rgba(55,78,59,0.6)" }}
      >
        <Plus className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="text-[12.5px] text-ink-600">
        This <span className="font-semibold text-ink-900">+ button</span> sits in the library
        header — tap it to add.
      </span>
    </div>
  );
}

function SearchMock() {
  return (
    <div
      aria-hidden
      className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5"
    >
      <Search className="h-4 w-4 shrink-0 text-ink-400" strokeWidth={2} />
      <span className="w-full text-[13px] text-ink-400">Search by title or author…</span>
    </div>
  );
}

function AddResultMock() {
  return (
    <div aria-hidden className="rounded-2xl border border-line bg-cream-50 px-3 py-2.5">
      <p className="text-[13px] font-semibold text-ink-900">The Name of the Wind</p>
      <p className="text-[12px] text-ink-600">Patrick Rothfuss · 2007</p>
      <span className="mt-1.5 inline-block rounded-full bg-forest-600 px-3 py-1 text-[11.5px] font-medium text-cream-50">
        + Add to library
      </span>
    </div>
  );
}

function SessionRowMock() {
  return (
    <div
      aria-hidden
      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-card text-[14px] font-medium text-ink-900"
    >
      <Timer className="h-[18px] w-[18px] text-forest-600" strokeWidth={1.9} />
      Reading Session
      <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
    </div>
  );
}

function StartSessionMock() {
  return (
    <div
      aria-hidden
      className="rounded-3xl border border-line bg-card px-4 py-4"
      style={cardShadow}
    >
      <p className="flex items-center gap-2 text-[14px] font-semibold text-ink-900">
        <BookOpenText className="h-4 w-4 text-forest-500" strokeWidth={1.8} />
        Start a Session
      </p>
      <p className="mt-0.5 pl-6 text-[12px] text-ink-600">
        Settle in — we&apos;ll keep the time while you read.
      </p>
      <span className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50">
        <CirclePlay className="h-5 w-5" strokeWidth={1.9} />
        Start Session
      </span>
    </div>
  );
}

function LiveSessionMock() {
  return (
    <div
      aria-hidden
      className="rounded-3xl border border-forest-600/25 bg-[#eef2e8] px-4 py-4 dark:bg-[#242e27]"
    >
      <p className="font-serif-display flex items-center gap-2 text-[15px] font-semibold text-ink-900">
        <span className="h-2.5 w-2.5 rounded-full bg-forest-600" />
        Session in Progress
      </p>
      <p className="mt-2 tabular-nums text-ink-900">
        <span className="font-serif-display text-[30px] font-semibold leading-none">24</span>
        <span className="ml-1.5 text-[12.5px] text-ink-600">min · started 8:12 PM · page 96</span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <span className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-line bg-card text-[13px] font-medium text-ink-600">
          <OctagonX className="h-4 w-4" strokeWidth={1.9} />
          Discard
        </span>
        <span className="flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-forest-600 text-[13px] font-medium text-cream-50">
          <Timer className="h-4 w-4" strokeWidth={2} />
          End Session
        </span>
      </div>
    </div>
  );
}

function EndDialogMock() {
  return (
    <div aria-hidden className="rounded-3xl border border-line bg-card px-4 py-4" style={cardShadow}>
      <p className="text-[14px] font-semibold text-ink-900">End session?</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-cream-100 px-3 py-2.5">
          <p className="text-[11px] font-medium text-ink-400">Stopped at page</p>
          <p className="font-serif-display text-[20px] font-semibold tabular-nums text-ink-900">
            132
          </p>
        </div>
        <div className="rounded-2xl bg-cream-100 px-3 py-2.5">
          <p className="text-[11px] font-medium text-ink-400">Minutes read</p>
          <p className="font-serif-display text-[20px] font-semibold tabular-nums text-ink-900">
            38
          </p>
        </div>
      </div>
      <span className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-forest-600 text-[13.5px] font-medium text-cream-50">
        <Check className="h-4 w-4" strokeWidth={2.2} />
        Save to ledger
      </span>
    </div>
  );
}

function HistoryMock() {
  const rows = [
    { d: "Today", range: "96 → 132", pages: "36 pages", min: "38 min" },
    { d: "Yesterday", range: "61 → 96", pages: "35 pages", min: "41 min" },
  ];
  return (
    <div aria-hidden>
      <p className="font-serif-display mb-2 text-[15px] font-semibold text-ink-900">
        Recent Sessions
      </p>
      <ul className="divide-y divide-cream-200 rounded-3xl border border-line bg-card px-4">
        {rows.map((r) => (
          <li
            key={r.d}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 py-3 text-[12.5px] tabular-nums"
          >
            <span className="font-medium text-ink-900">{r.d}</span>
            <span className="text-ink-600">{r.range}</span>
            <span className="text-ink-600">{r.pages}</span>
            <span className="text-right text-ink-400">{r.min}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProgressMock() {
  return (
    <div aria-hidden className="w-full rounded-2xl border border-line bg-card px-4 py-3.5">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="font-medium text-ink-600">Reading progress</span>
        <span className="font-semibold tabular-nums text-ink-900">44%</span>
      </div>
      <div className="mt-2 h-[6px] w-full overflow-hidden rounded-full bg-cream-200">
        <div className="h-full w-[44%] rounded-full bg-forest-600" />
      </div>
      <p className="mt-1.5 text-[12.5px] tabular-nums text-ink-600">
        132 <span className="text-ink-400">/ 300 pages</span>
      </p>
    </div>
  );
}

/* ---- Tab panels ---- */

function AddPanel() {
  return (
    <div className="flex flex-col gap-5">
      <Step n={1} title="Tap + in My Library" visual={<PlusButtonMock />}>
        New books always land in <span className="font-medium text-ink-900">Want to Read</span> —
        shelve first, sort later.
      </Step>
      <Step n={2} title="Search Open Library" visual={<AddResultMock />}>
        Search by title or author and pick the right match — cover, pages and year come along
        automatically.
      </Step>
      <Step n={3} title="Or scan a barcode">
        On the Add screen, scan the ISBN barcode on a physical book to look it up instantly.
      </Step>
      <Link
        href="/add"
        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
      >
        Try it — add a book
        <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
      </Link>
    </div>
  );
}

function ShelvePanel() {
  return (
    <div className="flex flex-col gap-5">
      <Step
        n={1}
        title="Two axes, not one"
        visual={
          <div aria-hidden className="flex flex-wrap gap-1.5">
            <StatusPill status="reading" />
            <OwnershipPill ownership="owned" />
          </div>
        }
      >
        Every book has a <span className="font-medium text-ink-900">reading status</span> (Want to
        Read · Reading · Read) and an{" "}
        <span className="font-medium text-ink-900">ownership state</span> (Owned · Want to Buy ·
        Lent · Borrowed). Change both from the book&apos;s detail page.
      </Step>
      <Step
        n={2}
        title="Filter the shelf"
        visual={
          <div
            aria-hidden
            className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-cream-50 px-3 py-2.5 text-[12px] font-medium text-ink-600"
          >
            <span className="rounded-full bg-forest-600 px-3 py-1 text-cream-50">Reading</span>
            <span className="rounded-full border border-line bg-card px-3 py-1">Owned</span>
            <span className="rounded-full border border-line bg-card px-3 py-1">Lent</span>
          </div>
        }
      >
        The Reading and Ownership dropdowns combine — e.g. “Reading + Owned” shows what
        you&apos;re into right now. Home-screen cards jump straight to a filtered shelf.
      </Step>
      <Step n={3} title="Search & views" visual={<SearchMock />}>
        Search by title or author, and switch between list, grid and cover-wall views — the app
        remembers your pick.
      </Step>
      <Link
        href="/library"
        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
      >
        Open My Library
        <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
      </Link>
    </div>
  );
}

function SessionsPanel() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-2 rounded-2xl border border-forest-600/25 bg-[#eef2e8] px-4 py-3 dark:bg-[#242e27]">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" strokeWidth={2} />
        <p className="text-[13px] leading-relaxed text-ink-900">
          <span className="font-semibold">The heart of Bookkeeper.</span> Sessions turn
          “I should read more” into a visible streak of minutes and pages.
        </p>
      </div>

      <Step n={1} title="Open the book, tap Reading Session" visual={<SessionRowMock />}>
        On any book&apos;s detail page you&apos;ll find the{" "}
        <span className="font-medium text-ink-900">Reading Session</span> row (timer icon). It
        opens your session desk: current page, progress bar and history.
      </Step>
      <Step n={2} title="Press Start Session and read" visual={<StartSessionMock />}>
        One tap starts the clock from your current page. Put the phone down and read — the timer
        runs even if you leave the app, and only one session can run at a time.
      </Step>
      <Step n={3} title="End Session when you stop" visual={<LiveSessionMock />}>
        Come back and hit <span className="font-medium text-ink-900">End Session</span>. Changed
        your mind? <span className="font-medium text-ink-900">Discard</span> throws the run away
        with nothing recorded.
      </Step>
      <Step n={4} title="Confirm page + minutes" visual={<EndDialogMock />}>
        Tell the ledger where you stopped and how long you read. That&apos;s it — the session is
        saved with pages, minutes and date.
      </Step>
      <Step n={5} title="Watch progress move" visual={<ProgressMock />}>
        Your current page advances, the progress bar climbs, and every run lands in{" "}
        <span className="font-medium text-ink-900">Recent Sessions</span> below.
      </Step>

      <div className="rounded-2xl border border-dashed border-line bg-card px-4 py-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
          Good to know
        </p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-ink-600">
          <li>Finished books keep their history “for remembrance” — nothing is lost.</li>
          <li>Forgot to start the timer? Just end a session and type the real minutes.</li>
          <li>Home-screen stats count every saved minute automatically.</li>
        </ul>
      </div>

      <div aria-hidden className="mt-1">
        <HistoryMock />
      </div>

      <Link
        href="/library?status=reading"
        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
      >
        Start a session on what you&apos;re reading
        <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
      </Link>
    </div>
  );
}

function LendingPanel() {
  return (
    <div className="flex flex-col gap-5">
      <Step
        n={1}
        title="Mark it Lent or Borrowed"
        visual={
          <div aria-hidden className="flex flex-wrap gap-1.5">
            <OwnershipPill ownership="lent" loanName="Aarav" />
            <OwnershipPill ownership="borrowed" loanName="Meera" />
          </div>
        }
      >
        On the book&apos;s detail page, set ownership to{" "}
        <span className="font-medium text-ink-900">Lent Out</span> or{" "}
        <span className="font-medium text-ink-900">Borrowed</span>.
      </Step>
      <Step n={2} title="Note who, when, and return-by">
        A small dialog asks for the person&apos;s name, the date, and an optional return-by date —
        so “who has Dune?” is answered at a glance in the library.
      </Step>
      <Step n={3} title="Get it back on the shelf">
        When the book returns, flip ownership back to Owned. The loan note clears itself.
      </Step>
    </div>
  );
}

function SyncPanel() {
  return (
    <div className="flex flex-col gap-5">
      <Step n={1} title="Works offline first">
        Your ledger lives on your device and opens instantly with no connection. Everything —
        books, sessions, loans — is saved locally.
      </Step>
      <Step n={2} title="Sign in to sync">
        Signing in quietly syncs your ledger to your private cloud copy, so a second device picks
        up where you left off.
      </Step>
      <Step n={3} title="Export a backup anytime">
        Profile → Backups downloads your whole ledger as a JSON file. Keep one somewhere safe
        before big clean-ups.
      </Step>
      <Link
        href="/profile"
        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line bg-card px-5 py-2.5 text-[13.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
      >
        Go to Profile → Backups
        <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
      </Link>
    </div>
  );
}

export default function HowToUsePage() {
  const [tab, setTab] = useState<TabId>("sessions");

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/profile" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              How to Use
            </h1>
            <span className="w-10" aria-hidden />
          </div>
          <p className="mt-1.5 text-center text-[13px] text-ink-600">
            Pick a topic — each guide fits on one screen.
          </p>

          {/* Feature tabs */}
          <nav
            aria-label="How-to topics"
            className="scrollbar-none -mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0"
          >
            {TABS.map((t) => {
              const active = tab === t.id;
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  aria-pressed={active}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-forest-600 text-cream-50"
                      : "border border-line bg-card text-ink-600 hover:text-ink-900"
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2} />
                  {t.label}
                  {t.id === "sessions" ? (
                    <span
                      aria-label="Featured guide"
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        active ? "bg-cream-50/25 text-cream-50" : "bg-cream-200 text-ink-600"
                      }`}
                    >
                      ★
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <section
            key={tab}
            aria-label={TABS.find((t) => t.id === tab)?.label}
            className="mt-4 rounded-3xl border border-line bg-card px-4 py-5 sm:px-6 sm:py-6"
            style={cardShadow}
          >
            {tab === "add" ? <AddPanel /> : null}
            {tab === "shelve" ? <ShelvePanel /> : null}
            {tab === "sessions" ? <SessionsPanel /> : null}
            {tab === "lending" ? <LendingPanel /> : null}
            {tab === "sync" ? <SyncPanel /> : null}
          </section>

          <p className="font-serif-display mt-6 text-center text-[13px] italic text-ink-400">
            A calmer mind, one book at a time.
          </p>
      </main>
      <BottomNav desktopOnly />
    </div>
  );
}
