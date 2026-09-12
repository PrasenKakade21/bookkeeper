import Link from "next/link";
import { ChartNoAxesColumn, House, LibraryBig, UserRound } from "lucide-react";

export type NavKey = "home" | "library" | "stats" | "profile";

const ITEMS: {
  key: NavKey;
  label: string;
  icon: typeof House;
  href?: string;
}[] = [
  { key: "home", label: "Home", icon: House, href: "/" },
  { key: "library", label: "Library", icon: LibraryBig, href: "/library" },
  { key: "stats", label: "Stats", icon: ChartNoAxesColumn, href: "/stats" },
  { key: "profile", label: "Profile", icon: UserRound, href: "/profile" },
];

export default function BottomNav({ active }: { active: NavKey }) {
  return (
    <nav
      aria-label="Primary"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-4"
    >
      <div className="pointer-events-auto grid w-full max-w-[430px] grid-cols-4 rounded-[22px] border border-line bg-card/95 px-2 py-2 backdrop-blur" style={{ boxShadow: "0 -8px 32px -16px rgba(43,42,38,0.3)" }}>
        {ITEMS.map(({ key, label, icon: Icon, href }) => {
          const isActive = key === active;
          const cls = `flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-colors ${
            isActive ? "text-forest-700" : "text-ink-400 hover:text-ink-600"
          }`;
          const inner = (
            <>
              <Icon
                className="h-5 w-5"
                strokeWidth={isActive ? 2.1 : 1.7}
                fill={isActive ? "currentColor" : "none"}
                fillOpacity={isActive ? 0.15 : 0}
              />
              {label}
            </>
          );
          return href ? (
            <Link key={key} href={href} aria-current={isActive ? "page" : undefined} className={cls}>
              {inner}
            </Link>
          ) : (
            <button
              key={key}
              type="button"
              title={`${label} — coming soon`}
              aria-disabled="true"
              className={`${cls} opacity-70`}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
