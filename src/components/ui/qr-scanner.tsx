"use client";

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useAdminData } from '@/lib/admin-data-context';
import { Camera as LucideCamera, X, QrCode, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Capacitor } from '@capacitor/core';
import { NativeSettings, AndroidSettings, IOSSettings } from 'capacitor-native-settings';
import { ensureCameraPermission } from '@/lib/native-camera';
import { takeQrPhoto } from '@/lib/qr-from-gallery';
import { campusRegisterPath, openIosRegistrationInBrowser, rememberCampusInvite } from '@/lib/campus-invite';
import { QrGalleryButton } from '@/components/ui/qr-gallery-button';

/**
 * QR Scanner component that uses the device camera to scan campus QR codes.
 * Loads html5-qrcode from CDN — zero npm dependencies.
 */

// Declare global type for the CDN-loaded library
declare global {
  interface Window {
    Html5Qrcode: any;
  }
}

interface QRScannerProps {
  onClose: () => void;
  /** Stay on the current screen and open registration there. */
  onCampus?: (campusId: string) => void;
}

export function QRScanner({ onClose, onCampus }: QRScannerProps) {
  const router = useRouter();
  const isIOS = Capacitor.getPlatform() === 'ios';
  const { campuses } = useAdminData();
  const scannerRef = useRef<any>(null);
  // The camera reports the same code many times a second; act on it once.
  const handledRef = useRef(false);
  const [isLoading, setIsLoading] = useState(!isIOS);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'permission' | 'scan' | 'init' | null>(null);
  const [scannedCampus, setScannedCampus] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) return;
    scannerRef.current = null;
    try {
      // A camera that never answers must not hold up the next screen.
      await Promise.race([
        scanner.stop(),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Still starting: the start routine below closes it once it is up.
    }
  }, []);

  const handleClose = useCallback(() => {
    handledRef.current = true;
    stopScanner();
    onClose();
  }, [stopScanner, onClose]);

  const extractCampusId = useCallback((text: string): string | null => {
    try {
      const url = new URL(text);
      const fromQuery = url.searchParams.get('campusId') || url.searchParams.get('campus');
      if (fromQuery) return decodeURIComponent(fromQuery).toLowerCase().trim();

      const pathParts = url.pathname.split('/').filter(Boolean);
      const registerIdx = pathParts.indexOf('register');
      if (registerIdx !== -1 && pathParts.length > registerIdx + 1) {
        return decodeURIComponent(pathParts[registerIdx + 1]).toLowerCase().trim();
      }
    } catch {
      // Not a URL — maybe just a campus ID
    }
    const campus = campuses.find(c => c.id.toLowerCase().trim() === text.toLowerCase().trim());
    if (campus) return campus.id;
    return null;
  }, [campuses]);

  const applyDecoded = useCallback((decodedText: string) => {
    if (handledRef.current) return;
    const extractedId = extractCampusId(decodedText);

    if (extractedId) {
      const campus = campuses.find(c => c.id.toLowerCase().trim() === extractedId.toLowerCase().trim());
      if (campus) {
        handledRef.current = true;
        setError(null);
        setErrorKind(null);
        setScannedCampus(campus.name);
        rememberCampusInvite(campus.id);
        if (onCampus) {
          void stopScanner().then(() => onCampus(campus.id));
          return;
        }
        const path = campusRegisterPath(campus.id);
        if (isIOS) {
          router.replace(path);
          return;
        }
        void stopScanner().then(() => {
          window.location.assign(path);
        });
      } else {
        setErrorKind('scan');
        setError(`Campus not found. Scanned ID: "${extractedId}".`);
      }
    } else {
      setErrorKind('scan');
      setError('This QR is for sign-in, not a campus code. Scan again, or pick your campus on the next screen.');
    }
  }, [campuses, extractCampusId, isIOS, onCampus, router, stopScanner]);

  // The camera keeps one running session and always calls the latest handler,
  // so a campus list refresh no longer restarts it and leaves a camera behind.
  const applyDecodedRef = useRef(applyDecoded);
  applyDecodedRef.current = applyDecoded;

  useEffect(() => {
    let mounted = true;
    handledRef.current = false;
    if (isIOS) {
      return () => { handledRef.current = true; };
    }

    const loadAndStart = async () => {
      if (!window.Html5Qrcode) {
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
        script.async = true;

        await new Promise<void>((resolve, reject) => {
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load QR scanner library'));
          document.head.appendChild(script);
        });
      }

      if (Capacitor.isNativePlatform()) {
        const allowed = await ensureCameraPermission();
        if (!allowed) {
          if (mounted) {
            setErrorKind('permission');
            setError('Camera is off. Enable it in Settings, then scan again.');
            setIsLoading(false);
          }
          return;
        }
      }

      if (!mounted) return;

      // Create scanner instance
      const scannerId = 'qr-reader';
      const html5QrCode = new window.Html5Qrcode(scannerId);
      scannerRef.current = html5QrCode;

      try {
        await html5QrCode.start(
          { facingMode: 'environment' }, // Use back camera
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0,
          },
          (decodedText: string) => {
            if (scannerRef.current === html5QrCode) applyDecodedRef.current(decodedText);
          },
          () => {
            // QR code not detected — silent, keep scanning
          }
        );
        if (scannerRef.current !== html5QrCode) {
          // Closed while the camera was still starting: shut it now.
          try {
            await html5QrCode.stop();
          } catch {
            // already stopped
          }
          return;
        }
        if (mounted) setIsLoading(false);
      } catch (err: any) {
        if (mounted) {
          setErrorKind('permission');
          if (err?.message?.includes?.('NotAllowedError') || err?.name === 'NotAllowedError') {
            setError('Camera is off. Enable it in Settings, then scan again.');
          } else {
            setError('Could not start the camera. Enable camera permission and try again.');
          }
          setIsLoading(false);
        }
      }
    };

    loadAndStart().catch(err => {
      if (mounted) {
        setErrorKind('init');
        setError(err.message || 'Failed to initialize scanner');
        setIsLoading(false);
      }
    });

    return () => {
      mounted = false;
      stopScanner();
    };
  }, [isIOS, stopScanner, retryKey]);

  const captureCampus = async () => {
    setIsLoading(true);
    setError(null);
    setErrorKind(null);
    try {
      if (!(await ensureCameraPermission())) {
        setErrorKind('permission');
        setError('Allow camera access in Settings or choose a QR photo from your gallery.');
        return;
      }
      if (handledRef.current) return;
      const text = await takeQrPhoto();
      if (text !== null) applyDecodedRef.current(text);
    } catch {
      setError('Could not read the QR code. Try a clearer photo or upload one from your gallery.');
    } finally {
      setIsLoading(false);
    }
  };

  const scannerOverlay = (content: React.ReactNode) => {
    const frame = (
      <div
        data-grace-overlay
        className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black p-4"
      >
        <button
          onClick={handleClose}
          aria-label="Close scanner"
          className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center mx-auto mb-3">
            <QrCode className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-xl font-bold text-white">Scan Campus QR Code</h2>
          <p className="text-white/60 text-sm mt-1">
            {isIOS
              ? 'Take a photo with the whole campus QR code in the frame, then tap Use Photo.'
              : 'Point your camera at a campus QR code, or upload a photo'}
          </p>
        </div>

        {content}
      </div>
    );
    if (typeof document === 'undefined') return frame;
    return createPortal(frame, document.body);
  };

  useEffect(() => {
    document.body.classList.remove('screen-capture-obscured');
    document.body.classList.add('grace-blocking-overlay');
    return () => {
      document.body.classList.remove('grace-blocking-overlay');
    };
  }, []);

  // iPhone app: scan and register in Safari, which does not freeze.
  const [browserFailed, setBrowserFailed] = useState(false);
  const browserStartedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!isIOS || !Capacitor.isNativePlatform() || browserStartedRef.current) return;
    browserStartedRef.current = true;
    void openIosRegistrationInBrowser('/login?showScanner=1').then((opened) => {
      if (opened) onCloseRef.current();
      else setBrowserFailed(true);
    });
  }, [isIOS]);

  if (isIOS && Capacitor.isNativePlatform() && !browserFailed) {
    return null;
  }

  if (isIOS) {
    if (scannedCampus) {
      return scannerOverlay(
        <p role="status" className="text-white">Opening registration for {scannedCampus}…</p>
      );
    }
    const openSettings = async () => {
      try {
        await NativeSettings.openIOS({ option: IOSSettings.App });
      } catch {
        setError('Open iPhone Settings and allow camera access for Grace Connect.');
      }
    };
    return scannerOverlay(
      <div className="w-full max-w-xs space-y-3 text-center">
        {error && <p role="alert" className="text-sm text-white">{error}</p>}
        {errorKind === 'permission' && (
          <Button className="w-full" onClick={openSettings}>Open Settings</Button>
        )}
        <Button className="w-full" disabled={isLoading} onClick={captureCampus}>
          <LucideCamera className="mr-2 h-4 w-4" />
          {isLoading ? 'Reading photo…' : 'Take QR photo'}
        </Button>
        <QrGalleryButton className="w-full" disabled={isLoading} onDecoded={applyDecoded} />
      </div>
    );
  }

  return scannerOverlay(
    <>
      {/* Scanner Container */}
      <div className="w-full max-w-sm relative">
        {/* Loading overlay */}
        {isLoading && !error && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/50 rounded-2xl">
            <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin mb-3" />
            <p className="text-white/70 text-sm">Starting camera...</p>
          </div>
        )}

        {/* Success overlay */}
        {scannedCampus && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-emerald-900/80 rounded-2xl">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center mb-3">
              <QrCode className="w-6 h-6 text-emerald-400" />
            </div>
            <p className="text-emerald-100 font-semibold">Campus Found!</p>
            <p className="text-emerald-200/70 text-sm mt-1">Redirecting to {scannedCampus}...</p>
          </div>
        )}

        {/* Error overlay */}
        {error && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/95 p-6 rounded-2xl border border-destructive/20 text-center">
            <AlertTriangle className="w-12 h-12 text-destructive mx-auto mb-3" />
            <p className="text-destructive font-semibold mb-1">Scan Failed</p>
            <p className="text-white/80 text-xs mb-4 leading-relaxed">{error}</p>
            <div className="flex flex-col gap-2 w-full max-w-[200px]">
              {errorKind === 'permission' ? (
                <Button
                  size="sm"
                  className="w-full bg-primary hover:bg-primary/90 text-white font-medium"
                  onClick={async () => {
                    const allowed = await ensureCameraPermission();
                    if (!allowed && Capacitor.isNativePlatform()) {
                      try {
                        await NativeSettings.openAndroid({ option: AndroidSettings.ApplicationDetails });
                      } catch {
                        // ignore
                      }
                      return;
                    }
                    setError(null);
                    setErrorKind(null);
                    setIsLoading(true);
                    setRetryKey((k) => k + 1);
                  }}
                >
                  Enable Camera
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="w-full bg-primary hover:bg-primary/90 text-white font-medium"
                  onClick={() => {
                    setError(null);
                    setErrorKind(null);
                    setIsLoading(true);
                    setRetryKey((k) => k + 1);
                  }}
                >
                  Scan again
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full text-white border-white/20 hover:bg-white/10"
                onClick={handleClose}
              >
                Close Scanner
              </Button>
              <QrGalleryButton
                className="w-full"
                beforePick={stopScanner}
                onDecoded={applyDecoded}
              />
            </div>
          </div>
        )}

        {/* QR Reader Element */}
        <div
          id="qr-reader"
          className="rounded-2xl overflow-hidden bg-muted/20"
          style={{ minHeight: 300 }}
        />
      </div>


      {/* Hint */}
      {!error && !scannedCampus && (
        <div className="mt-6 flex flex-col items-center gap-3">
          <QrGalleryButton beforePick={stopScanner} onDecoded={applyDecoded} />
          <p className="text-white/40 text-xs text-center max-w-xs">
            Ask your campus pastor for the QR code, or upload a screenshot of it.
          </p>
        </div>
      )}
    </>
  );
}
