"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BookOpenText,
  Check,
  ChevronRight,
  DatabaseBackup,
  Heart,
  Info,
  LoaderCircle,
  Pencil,
  Settings,
  Upload,
  X,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import ReadingGoalCard from "@/components/ReadingGoalCard";
import SyncSection from "@/components/SyncSection";
import { updateUser, useSession } from "@/lib/auth-client";
import { useBooks } from "@/store/books";

function ProfileIdentity() {
  const { data: session, isPending, refetch } = useSession();
  const sessionName = session?.user?.name?.trim() || "";
  const sessionImage = session?.user?.image || "";
  const displayName = sessionName || "reader";
  const initial = (displayName.charAt(0) || "R").toUpperCase();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEdit = () => {
    setDraft(sessionName);
    setError(null);
    setEditing(true);
  };

  const saveName = async () => {
    const next = draft.trim();
    if (saving || !next || next === sessionName) {
      if (next === sessionName) setEditing(false);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await updateUser({ name: next });
      if (res?.error) throw new Error(res.error.message ?? "Could not update your name.");
      // updateUser writes the DB but not the session cookie cache, so bypass
      // it here or the old name would linger for up to the cookie maxAge.
      await refetch({ query: { disableCookieCache: true } });
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update your name.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-5 flex items-center gap-4">
      {sessionImage ? (
        <img
          src={sessionImage}
          alt=""
          className="h-16 w-16 shrink-0 rounded-full object-cover"
          style={{ boxShadow: "0 10px 24px -12px rgba(55,78,59,0.7)" }}
        />
      ) : (
        <span
          aria-hidden
          className="font-serif-display flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-forest-600 text-[26px] font-semibold text-cream-50"
          style={{ boxShadow: "0 10px 24px -12px rgba(55,78,59,0.7)" }}
        >
          {isPending ? "·" : initial}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex items-center gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveName();
                if (e.key === "Escape") setEditing(false);
              }}
              placeholder="Your name"
              autoComplete="name"
              autoFocus
              maxLength={60}
              className="min-w-0 flex-1 rounded-xl border border-line bg-card px-3 py-1.5 text-[15px] font-medium text-ink-900 outline-none focus:border-forest-500"
            />
            <button
              type="button"
              onClick={() => void saveName()}
              disabled={saving || !draft.trim()}
              title="Save name"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-600 text-cream-50 transition-colors hover:bg-forest-700 disabled:opacity-40"
            >
              {saving ? (
                <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
              ) : (
                <Check className="h-4 w-4" strokeWidth={2.2} />
              )}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              title="Cancel"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100 disabled:opacity-40"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <p className="font-serif-display truncate text-[19px] font-semibold text-ink-900">
              {displayName}
            </p>
            {session ? (
              <button
                type="button"
                onClick={startEdit}
                title="Edit name"
                aria-label="Edit name"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-900"
              >
                <Pencil className="h-[14px] w-[14px]" strokeWidth={1.9} />
              </button>
            ) : null}
          </div>
        )}
        {error ? (
          <p className="mt-1 text-[12px] text-[#9a5b5b] dark:text-[#d69f9f]" role="alert">
            {error}
          </p>
        ) : null}
        <p className="mt-0.5 text-[13px] text-ink-600">More books. A calmer mind.</p>
        <BookCountLine />
      </div>
    </div>
  );
}

function BookCountLine() {
  const { books } = useBooks();
  return (
    <p className="mt-1 text-[12px] tabular-nums text-ink-400">
      {books.length} {books.length === 1 ? "book" : "books"} in your ledger
    </p>
  );
}

export default function ProfilePage() {
  const { books } = useBooks();
  const readCount = books.filter((b) => b.status === "read").length;
  const wishlist = books.filter((b) => b.ownership === "want-to-buy");

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <div className="mx-auto min-h-dvh w-full max-w-5xl pb-32 md:pb-12">
        <main className="px-5 pt-6 sm:px-8 md:pt-8">
          <header>
            <h1 className="font-serif-display text-[26px] font-semibold leading-tight text-ink-900">
              Profile
            </h1>
          </header>

          <div className="md:mt-5 md:grid md:grid-cols-12 md:items-start md:gap-8">
            <div className="md:col-span-6">
              <ProfileIdentity />

              <div className="mt-5">
                <ReadingGoalCard booksRead={readCount} initialTarget={12} />
              </div>

              <div className="mt-4">
                <SyncSection />
              </div>
            </div>

            <div className="mt-4 md:col-span-6 md:mt-5">
              <nav
                aria-label="Profile options"
                className="divide-y divide-cream-200 rounded-3xl border border-line bg-card"
                style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
              >
                <Link
                  href="/how-to-use"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                    <BookOpenText className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 text-[14px] font-medium text-ink-900">How to Use</span>
                  <span className="text-[12px] tabular-nums text-ink-400">Guide</span>
                  <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
                </Link>

                <Link
                  href="/about"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                    <Info className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 text-[14px] font-medium text-ink-900">About</span>
                  <span className="text-[12px] tabular-nums text-ink-400">Privacy & version</span>
                  <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
                </Link>

                <Link
                  href="/library?ownership=want-to-buy"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                    <Heart className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 text-[14px] font-medium text-ink-900">My Wishlist</span>
                  <span className="text-[12px] tabular-nums text-ink-400">
                    {wishlist.length} {wishlist.length === 1 ? "book" : "books"}
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
                </Link>

                <Link
                  href="/backups"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                    <DatabaseBackup className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 text-[14px] font-medium text-ink-900">Backups</span>
                  <span className="text-[12px] tabular-nums text-ink-400">Cloud & JSON</span>
                  <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
                </Link>

                <Link
                  href="/import"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                    <Upload className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 text-[14px] font-medium text-ink-900">Import Library</span>
                  <span className="text-[12px] tabular-nums text-ink-400">Goodreads & StoryGraph</span>
                  <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
                </Link>

                <Link
                  href="/settings"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-cream-100/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-ink-600">
                    <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 text-[14px] font-medium text-ink-900">Settings</span>
                  <span className="text-[12px] tabular-nums text-ink-400">Theme</span>
                  <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
                </Link>
              </nav>

              <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
                A calmer mind, one book at a time.
              </p>
            </div>
          </div>
        </main>
      </div>

      <BottomNav active="profile" />
    </div>
  );
}
