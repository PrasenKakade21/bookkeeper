"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText,
  ChartNoAxesColumn,
  DatabaseBackup,
  HelpCircle,
  House,
  LibraryBig,
  Plus,
  Search,
  Settings,
  Upload,
  UserRound,
} from "lucide-react";

export type NavKey = "home" | "library" | "stats" | "profile";

const ITEMS: {
  key: NavKey;
  label: string;
  icon: typeof House;
  href: string;
}[] = [
  { key: "home", label: "Home", icon: House, href: "/home" },
  { key: "library", label: "Library", icon: LibraryBig, href: "/library" },
  { key: "stats", label: "Stats", icon: ChartNoAxesColumn, href: "/stats" },
  { key: "profile", label: "Profile", icon: UserRound, href: "/profile" },
];

const UTILITY_LINKS = [
  { label: "Import", href: "/import", icon: Upload },
  { label: "Backups", href: "/backups", icon: DatabaseBackup },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "How to Use", href: "/how-to-use", icon: HelpCircle },
] as const;

export default function BottomNav({
  active,
  desktopOnly = false,
}: {
  active?: NavKey;
  desktopOnly?: boolean;
}) {
  const pathname = usePathname();

  const openCommandPalette = () => {
    window.dispatchEvent(new CustomEvent("bookkeeper:open-command-palette"));
  };

  return (
    <>
      {/* Mobile floating bottom navigation */}
      {!desktopOnly ? (
        <nav
          aria-label="Primary"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-4 md:hidden"
        >
          <div
            className="pointer-events-auto grid w-full max-w-md grid-cols-4 rounded-[22px] border border-line bg-card/95 px-2 py-2 backdrop-blur"
            style={{ boxShadow: "0 -8px 32px -16px rgba(43,42,38,0.3)" }}
          >
            {ITEMS.map(({ key, label, icon: Icon, href }) => {
              const isActive = key === active;
              return (
                <Link
                  key={key}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-colors ${
                    isActive ? "text-forest-700" : "text-ink-400 hover:text-ink-600"
                  }`}
                >
                  <Icon
                    className="h-5 w-5"
                    strokeWidth={isActive ? 2.1 : 1.7}
                    fill={isActive ? "currentColor" : "none"}
                    fillOpacity={isActive ? 0.15 : 0}
                  />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      {/* Tablet & desktop fixed left sidebar */}
      <aside
        aria-label="Primary"
        className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-60 lg:w-64 flex-col border-r border-line bg-card/90 px-4 py-6 backdrop-blur"
      >
        <Link href="/home" className="flex items-center gap-2.5 px-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-600 text-cream-50">
            <BookOpenText className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </span>
          <span className="font-serif-display text-[19px] font-semibold tracking-tight text-ink-900">
            Bookkeeper
          </span>
        </Link>

        <button
          type="button"
          onClick={openCommandPalette}
          className="mt-5 flex h-10 w-full items-center gap-2.5 rounded-2xl border border-line bg-cream-50 px-3 text-[13px] text-ink-400 transition-colors hover:border-forest-500/40 hover:text-ink-600"
        >
          <Search className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span className="flex-1 text-left">Quick search…</span>
          <kbd className="rounded-md border border-line bg-card px-1.5 py-0.5 font-sans text-[11px] font-medium text-ink-400">
            ⌘K
          </kbd>
        </button>

        <Link
          href="/add"
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 px-4 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          Add book
        </Link>

        <nav aria-label="Main sections" className="mt-5 flex flex-col gap-1">
          {ITEMS.map(({ key, label, icon: Icon, href }) => {
            const isActive = key === active;
            return (
              <Link
                key={key}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                  isActive
                    ? "bg-forest-600/10 text-forest-700 dark:bg-forest-600/20 dark:text-[#9db8a1]"
                    : "text-ink-600 hover:bg-cream-100 hover:text-ink-900"
                }`}
              >
                <Icon
                  className="h-[18px] w-[18px] shrink-0"
                  strokeWidth={isActive ? 2.1 : 1.75}
                  fill={isActive ? "currentColor" : "none"}
                  fillOpacity={isActive ? 0.14 : 0}
                />
                {label}
              </Link>
            );
          })}
        </nav>

        <nav
          aria-label="Utilities"
          className="mt-auto flex flex-col gap-0.5 border-t border-line pt-4"
        >
          {UTILITY_LINKS.map(({ label, href, icon: Icon }) => {
            const isUtilActive =
              pathname === href || Boolean(pathname && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                aria-current={isUtilActive ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                  isUtilActive
                    ? "bg-forest-600/10 text-forest-700 dark:bg-forest-600/20 dark:text-[#9db8a1]"
                    : "text-ink-400 hover:bg-cream-100 hover:text-ink-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
