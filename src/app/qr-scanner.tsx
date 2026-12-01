"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type BarcodeResult = { rawValue?: string };
type NativeBarcodeDetector = {
  detect: (source: ImageBitmapSource) => Promise<BarcodeResult[]>;
};

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

function resolveAllowedTarget(raw: string, currentOrigin: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, currentOrigin);
    if (parsed.origin !== currentOrigin) return null;
    if (
      parsed.pathname.startsWith("/enigmes/") ||
      parsed.pathname === "/rejoindre" ||
      parsed.pathname === "/depart"
    ) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
    return null;
  } catch {
    return null;
  }
}

export function QrScannerButton({
  label = "Scanner un QR",
  variant = "secondary",
  fullWidth = false,
}: {
  label?: string;
  variant?: "primary" | "secondary" | "nav";
  fullWidth?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const activeRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Pointe la caméra vers un QR code de la chasse.");
  const [error, setError] = useState<string>();

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    cancelAnimationFrame(rafRef.current);
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const openScanner = useCallback(() => {
    setError(undefined);
    setStatus("Ouverture de la caméra…");
    setOpen(true);
  }, []);

  const closeScanner = useCallback(() => {
    stopCamera();
    setOpen(false);
    if (dialogRef.current?.open) dialogRef.current.close();
  }, [stopCamera]);

  const handleDecoded = useCallback((rawValue: string) => {
    const target = resolveAllowedTarget(rawValue, window.location.origin);
    if (!target) {
      setError("Ce QR code ne fait pas partie de La Piste de la Hyène.");
      return false;
    }
    setError(undefined);
    setStatus("QR détecté, ouverture en cours…");
    stopCamera();
    if (dialogRef.current?.open) dialogRef.current.close();
    setOpen(false);
    window.location.assign(target);
    return true;
  }, [stopCamera]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();

    let cancelled = false;
    activeRef.current = true;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("La caméra n’est pas disponible dans ce navigateur (HTTPS requis). Tu peux scanner le QR directement avec l’appareil photo du téléphone.");
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        if (!cancelled) {
          setError("Accès à la caméra refusé ou indisponible. Autorise la caméra ou utilise l’appareil photo du téléphone.");
        }
        return;
      }

      if (cancelled || !activeRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Auto-play handled by playsInline + muted.
      }
      if (!cancelled) setStatus("Pointe la caméra vers un QR code de la chasse.");

      let nativeDetector: NativeBarcodeDetector | null = null;
      if (typeof window.BarcodeDetector === "function") {
        try {
          nativeDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
        } catch {
          nativeDetector = null;
        }
      }

      const jsQR = nativeDetector ? null : (await import("jsqr")).default;
      let lastScan = 0;

      const tick = async (now: number) => {
        if (cancelled || !activeRef.current) return;
        if (now - lastScan >= 180 && video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0) {
          lastScan = now;
          try {
            let found: string | undefined;
            if (nativeDetector) {
              const codes = await nativeDetector.detect(video);
              found = codes.find((code) => code.rawValue)?.rawValue;
            } else if (jsQR && canvasRef.current) {
              const canvas = canvasRef.current;
              const width = Math.min(video.videoWidth, 640);
              const height = Math.round((video.videoHeight / video.videoWidth) * width);
              if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
              }
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, width, height);
                const imageData = ctx.getImageData(0, 0, width, height);
                const decoded = jsQR(imageData.data, width, height, { inversionAttempts: "dontInvert" });
                found = decoded?.data;
              }
            }

            if (found && handleDecoded(found)) return;
          } catch {
            // Continuer la lecture à la frame suivante.
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    }

    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, handleDecoded, stopCamera]);

  const buttonClass =
    variant === "nav"
      ? "scanner-nav-btn"
      : variant === "primary"
        ? `game-button${fullWidth ? " game-button-full" : ""}`
        : `game-button game-button-secondary${fullWidth ? " game-button-full" : ""}`;

  return (
    <>
      <button type="button" className={buttonClass} onClick={openScanner}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 7V5a2 2 0 0 1 2-2h2" />
          <path d="M17 3h2a2 2 0 0 1 2 2v2" />
          <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
          <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
          <rect x="7" y="7" width="4" height="4" />
          <rect x="13" y="7" width="4" height="4" />
          <rect x="7" y="13" width="4" height="4" />
          <path d="M13 13h4v4h-4" />
        </svg>
        <span>{label}</span>
      </button>

      <dialog
        ref={dialogRef}
        className="scanner-dialog"
        aria-labelledby="scanner-title"
        onCancel={(event) => {
          event.preventDefault();
          closeScanner();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeScanner();
        }}
      >
        <div className="scanner-head">
          <div>
            <p className="eyebrow" style={{ marginBottom: "0.2rem" }}>Lecteur QR intégré</p>
            <h2 id="scanner-title" style={{ margin: 0 }}>Scanner un QR code</h2>
          </div>
          <button type="button" className="scanner-close" onClick={closeScanner} aria-label="Fermer le scanner">
            ✕
          </button>
        </div>

        <div className="scanner-viewfinder">
          <video ref={videoRef} className="scanner-video" playsInline muted />
          <div className="scanner-reticle" aria-hidden="true" />
          <canvas ref={canvasRef} hidden />
        </div>

        <p className="scanner-status" role="status">{status}</p>
        {error && <p className="game-error" role="alert">{error}</p>}

        <div className="scanner-footer">
          <button type="button" className="game-button game-button-secondary game-button-full" onClick={closeScanner}>
            Fermer
          </button>
        </div>
      </dialog>
    </>
  );
}
