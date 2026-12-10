import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Flashlight, Loader2, PenLine, X, ZoomIn } from 'lucide-react';
import type { WeightUnit } from '../../data/db';
import { displayWeight } from '../../data/metrics';
import { hapticSuccess, hapticTap, hapticWarning } from '../../ui/utils/haptics';
import { CameraPermissionView } from './CameraPermissionView';
import {
  captureAndPreprocessVideoRegion,
  clearCanvasMemory,
} from './imagePreprocess';
import { preloadOcrWorker, recognizeScaleCanvas } from './ocrEngine';
import type { ScanReadingType } from './ocrParser';

export interface ScannedResult {
  weightKg: number | null;
  bodyFatPct: number | null;
  photoDeleted: boolean;
}

interface ScaleScannerModalProps {
  isOpen: boolean;
  unit: WeightUnit;
  initialMode?: ScanReadingType;
  existingWeightKg?: number | null;
  onClose: () => void;
  onManualFallback: () => void;
  onComplete: (result: ScannedResult) => void;
}

type PermissionStage = 'checking' | 'explain' | 'denied' | 'unsupported' | 'streaming';

interface ExtendedTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  zoom?: { min: number; max: number; step?: number };
}

export function ScaleScannerModal({
  isOpen,
  unit,
  initialMode = 'weight',
  existingWeightKg = null,
  onClose,
  onManualFallback,
  onComplete,
}: ScaleScannerModalProps) {
  const [stage, setStage] = useState<PermissionStage>('checking');
  const [permError, setPermError] = useState<string | undefined>(undefined);
  const [scanMode, setScanMode] = useState<ScanReadingType>(initialMode);
  const [capturedWeightKg, setCapturedWeightKg] = useState<number | null>(existingWeightKg);
  const [capturedBodyFatPct, setCapturedBodyFatPct] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Preparing on-device OCR…');
  const [processingCapture, setProcessingCapture] = useState(false);
  const [ocrReady, setOcrReady] = useState(false);
  const [photoDeletedConfirmed, setPhotoDeletedConfirmed] = useState(false);

  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<1 | 2>(1);
  const [hardwareZoomMax, setHardwareZoomMax] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const guideBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const ocrBusyRef = useRef(false);
  const stabilityRef = useRef<{ value: number | null; count: number }>({
    value: null,
    count: 0,
  });

  const stopCameraAndScrub = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    clearCanvasMemory(canvasRef.current);
    for (const url of blobUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    blobUrlsRef.current = [];
    setTorchOn(false);
    setTorchSupported(false);
    setZoomLevel(1);
    setHardwareZoomMax(null);
  }, []);

  const startCameraStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermError('Camera API is unavailable. Open Scale Snap over HTTPS to enable scanning.');
      setStage('unsupported');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack?.getCapabilities) {
        try {
          const caps = videoTrack.getCapabilities() as ExtendedTrackCapabilities;
          setTorchSupported(Boolean(caps.torch));
          if (caps.zoom && caps.zoom.max >= 2) {
            setHardwareZoomMax(caps.zoom.max);
          }
        } catch {
          // Ignore capability inspection failures on older browsers
        }
      }

      setStage('streaming');
      setPermError(undefined);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setPermError(
          'Camera permission was denied. Enable Camera access in your browser settings or enter manually.'
        );
        setStage('denied');
      } else {
        setPermError(
          'Could not access the rear camera on this device. You can still log manually.'
        );
        setStage('unsupported');
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCameraAndScrub();
      return;
    }

    setScanMode(initialMode);
    setCapturedWeightKg(existingWeightKg);
    setCapturedBodyFatPct(null);
    setProcessingCapture(false);
    setOcrReady(false);
    setPhotoDeletedConfirmed(false);
    stabilityRef.current = { value: null, count: 0 };
    setStatusMessage('Preparing on-device OCR…');

    let cancelled = false;
    preloadOcrWorker()
      .then(() => {
        if (!cancelled) {
          setOcrReady(true);
          setStatusMessage('Fit the scale display inside the box');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatusMessage('OCR failed to initialize. Try manual entry.');
        }
      });

    async function checkPermission() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStage('unsupported');
        return;
      }

      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({
            name: 'camera' as PermissionName,
          });
          if (cancelled) return;
          if (perm.state === 'granted') {
            await startCameraStream();
            return;
          }
          if (perm.state === 'denied') {
            setStage('denied');
            return;
          }
        }
      } catch {
        // Safari does not support permissions.query({ name: 'camera' })
      }
      if (!cancelled) {
        setStage('explain');
      }
    }

    void checkPermission();

    return () => {
      cancelled = true;
      stopCameraAndScrub();
    };
  }, [isOpen, initialMode, existingWeightKg, startCameraStream, stopCameraAndScrub]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCameraAndScrub();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, stopCameraAndScrub]);

  useEffect(() => {
    if (stage !== 'streaming' || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => {
      // Autoplay handled by muted + playsInline
    });
  }, [stage]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    hapticTap();
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const toggleZoom = async () => {
    hapticTap();
    const next: 1 | 2 = zoomLevel === 1 ? 2 : 1;
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && hardwareZoomMax != null) {
      try {
        await track.applyConstraints({
          advanced: [{ zoom: Math.min(next, hardwareZoomMax) } as unknown as MediaTrackConstraintSet],
        });
      } catch {
        // Fallback to digital zoom preview/crop below
      }
    }
    setZoomLevel(next);
  };

  const finishSession = useCallback(
    (weightKg: number | null, bodyFatPct: number | null) => {
      stopCameraAndScrub();
      onComplete({
        weightKg,
        bodyFatPct,
        photoDeleted: true,
      });
    },
    [onComplete, stopCameraAndScrub]
  );

  const handleDetectedReading = useCallback(
    (value: number, canonicalKg: number | null) => {
      hapticSuccess();
      stabilityRef.current = { value: null, count: 0 };

      if (scanMode === 'weight' && canonicalKg != null) {
        setCapturedWeightKg(canonicalKg);
        setPhotoDeletedConfirmed(true);
        setStatusMessage(
          `Captured ${displayWeight(canonicalKg, unit, 1).toFixed(1)} ${unit} · Photo deleted ✓`
        );
      } else if (scanMode === 'bodyFat') {
        setCapturedBodyFatPct(value);
        setPhotoDeletedConfirmed(true);
        finishSession(capturedWeightKg, value);
      }
    },
    [scanMode, unit, finishSession, capturedWeightKg]
  );

  const digitalZoomFactor = hardwareZoomMax != null ? 1 : zoomLevel;

  // Auto-capture stability polling (~550ms interval -> 2 matching readings = ~1.1s)
  useEffect(() => {
    if (!isOpen || stage !== 'streaming' || !ocrReady) return;
    if (scanMode === 'weight' && capturedWeightKg != null && initialMode === 'weight') {
      return;
    }

    const intervalId = window.setInterval(async () => {
      if (ocrBusyRef.current || processingCapture) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }

      ocrBusyRef.current = true;
      try {
        const ok = captureAndPreprocessVideoRegion(
          video,
          canvasRef.current,
          guideBoxRef.current,
          digitalZoomFactor
        );
        if (!ok) return;

        const { reading } = await recognizeScaleCanvas(
          canvasRef.current,
          scanMode,
          unit,
          false
        );

        if (!reading) {
          stabilityRef.current = { value: null, count: 0 };
          return;
        }

        const prev = stabilityRef.current;
        if (prev.value != null && Math.abs(prev.value - reading.value) < 0.05) {
          const nextCount = prev.count + 1;
          stabilityRef.current = { value: reading.value, count: nextCount };
          if (nextCount >= 2) {
            handleDetectedReading(reading.value, reading.canonicalKg);
          }
        } else {
          stabilityRef.current = { value: reading.value, count: 1 };
          setStatusMessage(
            scanMode === 'weight'
              ? `Hold steady… ${reading.value.toFixed(1)} ${unit}`
              : `Hold steady… ${reading.value.toFixed(1)}%`
          );
        }
      } finally {
        clearCanvasMemory(canvasRef.current);
        ocrBusyRef.current = false;
      }
    }, 550);

    return () => window.clearInterval(intervalId);
  }, [
    isOpen,
    stage,
    ocrReady,
    scanMode,
    unit,
    processingCapture,
    capturedWeightKg,
    initialMode,
    digitalZoomFactor,
    handleDetectedReading,
  ]);

  const handleManualShutter = async () => {
    const video = videoRef.current;
    if (!video || processingCapture) return;

    hapticTap();
    setProcessingCapture(true);
    setStatusMessage('Reading display…');

    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }

    try {
      while (ocrBusyRef.current) {
        await new Promise((r) => setTimeout(r, 40));
      }
      ocrBusyRef.current = true;
      const ok = captureAndPreprocessVideoRegion(
        video,
        canvasRef.current,
        guideBoxRef.current,
        digitalZoomFactor
      );
      if (!ok) {
        setStatusMessage('Camera frame unavailable. Try again.');
        return;
      }

      const { reading } = await recognizeScaleCanvas(canvasRef.current, scanMode, unit, true);
      setPhotoDeletedConfirmed(true);

      if (reading) {
        handleDetectedReading(reading.value, reading.canonicalKg);
      } else {
        hapticWarning();
        setStatusMessage(
          scanMode === 'weight'
            ? `No valid ${unit} reading found. Center digits or tap 2x zoom.`
            : 'No body fat % (3–60%) found. Center digits in the box.'
        );
      }
    } finally {
      clearCanvasMemory(canvasRef.current);
      ocrBusyRef.current = false;
      setProcessingCapture(false);
    }
  };

  if (!isOpen) return null;

  if (stage === 'checking') {
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 60,
          background: '#0F0F10',
          color: '#fff',
          display: 'grid',
          placeItems: 'center',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Opening camera"
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <Loader2 size={28} className="spin" aria-hidden="true" />
          <span className="t-subhead">Preparing camera…</span>
        </div>
      </div>
    );
  }

  if (stage === 'explain' || stage === 'denied' || stage === 'unsupported') {
    return (
      <CameraPermissionView
        status={stage}
        errorMessage={permError}
        onContinue={() => void startCameraStream()}
        onManualFallback={() => {
          stopCameraAndScrub();
          onManualFallback();
        }}
        onCancel={() => {
          stopCameraAndScrub();
          onClose();
        }}
      />
    );
  }

  const waitingForBodyFatChoice =
    scanMode === 'weight' && capturedWeightKg != null && initialMode === 'weight';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: '#000000',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Scale camera scanner"
    >
      {/* Live camera preview */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: digitalZoomFactor > 1 ? `scale(${digitalZoomFactor})` : undefined,
          transformOrigin: 'center center',
          transition: 'transform 0.2s ease-out',
        }}
      />

      {/* Top minimal bar */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          padding: 'calc(env(safe-area-inset-top) + 12px) 16px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <button
          type="button"
          onClick={() => {
            hapticTap();
            stopCameraAndScrub();
            onClose();
          }}
          aria-label="Close scanner"
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '999px',
            border: 0,
            background: 'rgba(17, 17, 17, 0.72)',
            color: '#ffffff',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={22} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div
          style={{
            padding: '8px 14px',
            borderRadius: '999px',
            background: 'rgba(17, 17, 17, 0.76)',
            fontSize: 'var(--text-footnote)',
            fontWeight: 700,
          }}
        >
          {capturedWeightKg != null && scanMode === 'bodyFat'
            ? `Weight ${displayWeight(capturedWeightKg, unit, 1).toFixed(1)} ${unit} ✓`
            : scanMode === 'weight'
              ? `Scanning Weight (${unit})`
              : 'Scanning Body Fat %'}
        </div>

        <div style={{ width: '44px' }} aria-hidden="true" />
      </div>

      {/* Centered responsive guide box + live status pill */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px',
          padding: '0 16px',
          pointerEvents: 'none',
        }}
      >
        <div
          ref={guideBoxRef}
          style={{
            width: 'min(86vw, 440px)',
            height: 'clamp(112px, 21dvh, 168px)',
            borderRadius: '22px',
            border: '2.5px solid #F07A2A',
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.48)',
          }}
        />

        <div
          role="status"
          aria-live="polite"
          style={{
            padding: '8px 14px',
            borderRadius: '999px',
            background: 'rgba(17, 17, 17, 0.82)',
            fontSize: 'var(--text-footnote)',
            fontWeight: 600,
            textAlign: 'center',
            maxWidth: '90vw',
          }}
        >
          {statusMessage}
        </div>
      </div>

      {/* Bottom one-handed thumb deck */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          padding: '12px 18px calc(env(safe-area-inset-bottom) + 20px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
          background: 'linear-gradient(to top, rgba(0,0,0,0.78) 65%, rgba(0,0,0,0))',
        }}
      >
        {waitingForBodyFatChoice ? (
          <div
            style={{
              width: '100%',
              maxWidth: '440px',
              background: '#1C1C1E',
              borderRadius: '26px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="t-headline" style={{ color: '#ffffff' }}>
                Weight: {displayWeight(capturedWeightKg, unit, 1).toFixed(1)} {unit}
              </span>
              {photoDeletedConfirmed && (
                <span style={{ fontSize: 'var(--text-caption-1)', color: '#45de6b', fontWeight: 700 }}>
                  Photo deleted ✓
                </span>
              )}
            </div>
            <p className="t-footnote" style={{ margin: 0, color: '#A1A1AA' }}>
              Scan body fat % when your scale cycles, or review and save now.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                className="btn"
                style={{ background: '#2C2C2E', color: '#ffffff' }}
                onClick={() => {
                  hapticTap();
                  stabilityRef.current = { value: null, count: 0 };
                  setScanMode('bodyFat');
                  setStatusMessage('Point at body fat % reading');
                }}
              >
                Scan Body Fat %
              </button>
              <button
                type="button"
                className="btn btn--prominent"
                onClick={() => {
                  hapticTap();
                  finishSession(capturedWeightKg, capturedBodyFatPct);
                }}
              >
                <Check size={18} strokeWidth={2.3} aria-hidden="true" />
                <span>Review & Save</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Quick mode switch in thumb zone */}
            <div
              role="group"
              aria-label="Scan mode"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
                padding: '4px',
                borderRadius: '999px',
                background: 'rgba(28, 28, 30, 0.85)',
                width: 'min(84vw, 280px)',
              }}
            >
              {(['weight', 'bodyFat'] as const).map((m) => {
                const active = scanMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      hapticTap();
                      stabilityRef.current = { value: null, count: 0 };
                      setScanMode(m);
                      setStatusMessage(
                        m === 'weight'
                          ? 'Fit the scale display inside the box'
                          : 'Point at body fat % reading'
                      );
                    }}
                    style={{
                      minHeight: '44px',
                      border: 0,
                      borderRadius: '999px',
                      cursor: 'pointer',
                      fontSize: 'var(--text-footnote)',
                      fontWeight: 700,
                      background: active ? '#F07A2A' : 'transparent',
                      color: active ? '#111111' : '#FFFFFF',
                    }}
                  >
                    {m === 'weight' ? `Weight (${unit})` : 'Body Fat %'}
                  </button>
                );
              })}
            </div>

            {/* 3-zone thumb controls: Manual | Shutter | Zoom & Torch */}
            <div
              style={{
                width: '100%',
                maxWidth: '420px',
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <button
                  type="button"
                  onClick={() => {
                    hapticTap();
                    stopCameraAndScrub();
                    onManualFallback();
                  }}
                  style={{
                    minHeight: '48px',
                    padding: '0 16px',
                    borderRadius: '999px',
                    border: 0,
                    background: 'rgba(28, 28, 30, 0.86)',
                    color: '#ffffff',
                    fontSize: 'var(--text-footnote)',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <PenLine size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Manual</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleManualShutter()}
                disabled={!ocrReady || processingCapture}
                aria-label={
                  scanMode === 'weight'
                    ? 'Capture weight reading'
                    : 'Capture body fat percentage reading'
                }
                style={{
                  width: '76px',
                  height: '76px',
                  borderRadius: '999px',
                  border: '4px solid #F07A2A',
                  background: processingCapture ? 'rgba(240,122,42,0.35)' : 'rgba(255,255,255,0.2)',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <span
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '999px',
                    background: '#ffffff',
                    display: 'block',
                  }}
                />
              </button>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => void toggleZoom()}
                  aria-label={`Toggle camera zoom, currently ${zoomLevel}x`}
                  style={{
                    minWidth: '48px',
                    height: '48px',
                    padding: '0 12px',
                    borderRadius: '999px',
                    border: 0,
                    background: zoomLevel === 2 ? '#F07A2A' : 'rgba(28, 28, 30, 0.86)',
                    color: zoomLevel === 2 ? '#111111' : '#ffffff',
                    fontSize: 'var(--text-footnote)',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer',
                  }}
                >
                  <ZoomIn size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>{zoomLevel}x</span>
                </button>

                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    aria-label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                    aria-pressed={torchOn}
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '999px',
                      border: 0,
                      background: torchOn ? '#F07A2A' : 'rgba(28, 28, 30, 0.86)',
                      color: torchOn ? '#111111' : '#ffffff',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Flashlight size={18} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {scanMode === 'bodyFat' && capturedWeightKg != null && (
              <button
                type="button"
                className="btn btn--plain"
                style={{ color: '#ffffff' }}
                onClick={() => {
                  hapticTap();
                  finishSession(capturedWeightKg, null);
                }}
              >
                Skip Body Fat %
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
