"use client";

import { useEffect } from "react";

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
