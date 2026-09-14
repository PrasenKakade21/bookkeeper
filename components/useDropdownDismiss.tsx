"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/**
 * Shared dropdown dismissal: Escape closes the open menu. Click-off is
 * handled by a transparent fixed backdrop rendered under the menu
 * (see DismissBackdrop) so taps anywhere outside close it.
 */
export function useDropdownDismiss(open: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

/** Transparent click-catcher rendered under an open menu (menu is z-10). */
export function DismissBackdrop({ onClose }: { onClose: () => void }) {
  return (
    <button
      aria-hidden
      tabIndex={-1}
      onClick={onClose}
      className="fixed inset-0 z-[5] cursor-default bg-transparent"
    />
  );
}

/**
 * Auto-flip for dropdown menus: measures the open menu against the
 * viewport, and when it would overflow the bottom (e.g. a picker near the
 * end of the page) returns `up: true` so the menu renders above its
 * trigger instead. Only flips when the menu actually fits above;
 * otherwise it stays below. Re-measures on scroll/resize and when
 * `menuKey` changes (for async content like search results).
 */
export function useDropdownFlip(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  menuRef: RefObject<HTMLElement | null>,
  menuKey: unknown = null,
): boolean {
  const [up, setUp] = useState(false);

  useLayoutEffect(() => {
    // Closed menus unmount; `place()` below corrects `up` before paint on
    // every open, so no reset is needed here.
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current;
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const rect = anchor.getBoundingClientRect();
      const need = menu.offsetHeight + 12;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setUp(spaceBelow < need && spaceAbove >= need);
    };
    place();
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [open, menuKey, anchorRef, menuRef]);

  return up;
}
