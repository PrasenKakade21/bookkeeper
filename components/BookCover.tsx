import type { Book } from "@/data/books";
import CoverPhoto from "./CoverPhoto";

function Motif({ motif, color }: { motif: Book["cover"]["motif"]; color: string }) {
  switch (motif) {
    case "sun":
      return (
        <div className="flex justify-center" aria-hidden>
          <div
            className="h-10 w-10 rounded-full"
            style={{ background: `radial-gradient(circle at 35% 35%, ${color}, transparent 70%)`, border: `1.5px solid ${color}` }}
          />
        </div>
      );
    case "orbit":
      return (
        <div className="flex justify-center" aria-hidden>
          <div className="relative h-9 w-14">
            <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ backgroundColor: color }} />
            <div className="absolute inset-0 rounded-[50%] border" style={{ borderColor: color, transform: "rotate(-18deg)" }} />
          </div>
        </div>
      );
    case "waves":
      return (
        <div className="flex flex-col items-center gap-[3px]" aria-hidden>
          {[22, 28, 34].map((w) => (
            <div key={w} className="h-[1.5px] rounded-full" style={{ width: w, backgroundColor: color }} />
          ))}
        </div>
      );
    case "arch":
      return (
        <div className="flex justify-center" aria-hidden>
          <div className="h-8 w-8 rounded-t-full border-[1.5px] border-b-0" style={{ borderColor: color }} />
        </div>
      );
    case "grid":
      return (
        <div className="grid grid-cols-3 gap-[3px] justify-center w-fit mx-auto" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[5px] w-[5px] rounded-[1.5px]" style={{ backgroundColor: color, opacity: i < 3 ? 1 : 0.45 }} />
          ))}
        </div>
      );
    case "columns":
    default:
      return (
        <div className="flex items-end justify-center gap-[4px]" aria-hidden>
          {[18, 26, 22].map((h, i) => (
            <div key={i} className="w-[5px] rounded-[2px]" style={{ height: h, backgroundColor: color, opacity: 0.85 }} />
          ))}
        </div>
      );
  }
}

export default function BookCover({
  book,
  size = "row",
}: {
  book: Book;
  size?: "large" | "featured" | "row" | "mini" | "fluid";
}) {
  const dims =
    size === "large"
      ? "h-[216px] w-[152px] rounded-[12px]"
      : size === "featured"
        ? "h-[168px] w-[118px] rounded-[10px]"
        : size === "mini"
          ? "h-[52px] w-[38px] rounded-[6px]"
          : size === "fluid"
            ? "aspect-[46/64] w-full rounded-[8px]"
            : "h-[64px] w-[46px] rounded-[7px]";

  const titleSize =
    size === "large"
      ? "text-[16px] leading-[1.2]"
      : size === "featured"
        ? "text-[13px] leading-[1.15]"
        : size === "mini"
          ? "text-[5px] leading-tight"
          : "text-[6.5px] leading-tight";

  return (
    <div
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden border p-2 ${dims}`}
      style={{
        backgroundColor: book.cover.bg,
        borderColor: "rgba(43,42,38,0.14)",
        boxShadow: "0 8px 20px -12px rgba(43,42,38,0.35), inset 0 0 0 1px rgba(255,255,255,0.35)",
      }}
    >
      {/* spine */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-[7px]"
        style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.16), transparent)" }}
      />
      <p
        className="text-center font-sans font-medium uppercase"
        style={{
          color: book.cover.sub,
          fontSize: size === "large" || size === "featured" ? 7 : 4.5,
          letterSpacing: "0.12em",
        }}
      >
        {book.cover.smallCapsTop}
      </p>
      <div className="px-1 text-center">
        <p className={`font-serif-display font-semibold ${titleSize}`} style={{ color: book.cover.ink }}>
          {book.title}
        </p>
      </div>
      <Motif motif={book.cover.motif} color={book.cover.band} />
      {/* real cover photo from the on-device cache (nothing until ready) */}
      <CoverPhoto coverUrl={book.coverUrl} />
    </div>
  );
}
