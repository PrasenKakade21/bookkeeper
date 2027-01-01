"use client";

import { useEffect, useRef, useState } from "react";
import { CameraOff, LoaderCircle, X } from "lucide-react";

type Phase = "starting" | "scanning" | "error";

function Corner({ className }: { className: string }) {
  return <span aria-hidden className={`absolute h-8 w-8 rounded-[6px] border-[3px] border-cream-50 ${className}`} />;
}

/**
 * Full-screen camera barcode scanner (ISBN / EAN-13). Calls `onDetected`
 * once with the decoded digits, then lets the parent unmount it.
 */
export default function BarcodeScanner({
  onDetected,
  onClose,
}: {
  onDetected: (code: string) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");
  const onDetectedRef = useRef(onDetected);

  // Keep the latest callback without restarting the camera effect.
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let cancelled = false;
    // Per-mount guard (not a shared ref): React StrictMode in dev mounts,
    // cleans up, and remounts — a ref set in cleanup would poison the
    // remount and swallow every future detection.
    let fired = false;
    // `stop()` throws *synchronously* ("Cannot stop, scanner is not running
    // or paused") when called twice, which crashes the page — so teardown
    // must only ever attempt one stop per mount.
    let stopped = false;

    function teardown(s: import("html5-qrcode").Html5Qrcode | null) {
      if (!s || stopped) return;
      stopped = true;
      let stopPromise: Promise<unknown> | null = null;
      try {
        stopPromise = s.stop();
      } catch {
        // Never started or already stopped — just clear the UI.
        try {
          s.clear();
        } catch {
          // Already torn down.
        }
        return;
      }
      Promise.resolve(stopPromise)
        .catch(() => undefined)
        .then(() => {
          try {
            s.clear();
          } catch {
            // Already torn down.
          }
        });
    }

    async function run() {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (cancelled) return;

        const cameras = await Html5Qrcode.getCameras();
        if (cancelled) return;
        if (!cameras || cameras.length === 0) {
          setError("No camera found on this device. Type the ISBN into search instead.");
          setPhase("error");
          return;
        }

        scanner = new Html5Qrcode("bookkeeper-barcode-reader", {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
          ],
          verbose: false,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        });
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 260, height: 130 } },
          (decoded: string) => {
            if (fired || cancelled) return;
            fired = true;
            // Stop the camera first so the viewfinder doesn't keep firing
            // while the parent closes this overlay and looks up the ISBN.
            const current = scanner;
            teardown(current);
            onDetectedRef.current(decoded);
          },
          () => {
            // Per-frame misses are normal while aiming — stay silent.
          },
        );
        if (cancelled) {
          teardown(scanner);
          return;
        }
        setPhase("scanning");
      } catch (e) {
        if (cancelled) return;
        const name = e instanceof Error ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Camera access was denied. Allow it in your browser settings, or type the ISBN into search instead."
            : "Couldn't start the camera (it needs HTTPS or localhost). Type the ISBN into search instead.",
        );
        setPhase("error");
      }
    }

    run();
    return () => {
      cancelled = true;
      fired = true;
      teardown(scanner);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-ink-900/90 sm:items-center" role="dialog" aria-modal="true" aria-label="Scan book barcode">
      <div className="relative flex w-full max-w-lg flex-col px-5 pb-8 pt-6">
        <div className="flex items-center gap-3">
          <h2 className="font-serif-display flex-1 text-center text-[19px] font-semibold text-cream-50">
            Scan Barcode
          </h2>
          <button
            onClick={onClose}
            aria-label="Close scanner"
            className="absolute right-5 top-6 flex h-10 w-10 items-center justify-center rounded-full bg-cream-50/10 text-cream-50 transition-colors hover:bg-cream-50/20"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="relative mt-6 overflow-hidden rounded-3xl bg-black">
          {/* html5-qrcode renders its <video> here */}
          <div id="bookkeeper-barcode-reader" className="min-h-56 w-full [&_video]:rounded-3xl" />
          {phase !== "error" ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
              <div className="relative h-32 w-64">
                <Corner className="left-0 top-0 border-b-0 border-r-0" />
                <Corner className="right-0 top-0 border-b-0 border-l-0" />
                <Corner className="bottom-0 left-0 border-r-0 border-t-0" />
                <Corner className="bottom-0 right-0 border-l-0 border-t-0" />
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex flex-col items-center gap-2 text-center">
          {phase === "starting" ? (
            <p className="flex items-center gap-2 text-[13.5px] text-cream-50/90">
              <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
              Starting camera…
            </p>
          ) : phase === "error" ? (
            <p className="flex max-w-72 items-start gap-2 text-[13.5px] leading-relaxed text-cream-50/90">
              <CameraOff className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.9} />
              {error}
            </p>
          ) : (
            <p className="max-w-72 text-[13.5px] leading-relaxed text-cream-50/90">
              Point at the barcode on the back cover — usually under the ISBN.
            </p>
          )}
          <button
            onClick={onClose}
            className="mt-2 h-11 w-full rounded-2xl bg-cream-50 text-[14.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
