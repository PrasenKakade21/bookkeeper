"use client";

import { useLocalCover } from "@/lib/covers";

/**
 * Real cover photo laid over the typographic cover. Renders nothing until
 * the on-device copy is ready, so the motif underneath acts as the
 * placeholder (and the permanent fallback when offline or coverless).
 */
export default function CoverPhoto({ coverUrl }: { coverUrl?: string | null }) {
  const src = useLocalCover(coverUrl);
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}
