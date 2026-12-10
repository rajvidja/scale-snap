import { Camera, ChevronLeft, PenLine, ShieldCheck } from 'lucide-react';
import { hapticTap } from '../../ui/utils/haptics';

interface CameraPermissionViewProps {
  status: 'explain' | 'denied' | 'unsupported';
  errorMessage?: string;
  onContinue: () => void;
  onManualFallback: () => void;
  onCancel: () => void;
}

export function CameraPermissionView({
  status,
  errorMessage,
  onContinue,
  onManualFallback,
  onCancel,
}: CameraPermissionViewProps) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'var(--bg-grouped)',
        color: 'var(--label)',
        display: 'flex',
        flexDirection: 'column',
        padding:
          'calc(env(safe-area-inset-top) + 12px) clamp(16px, 5vw, 24px) calc(env(safe-area-inset-bottom) + 24px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-perm-title"
    >
      <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '16px' }}>
        <button
          type="button"
          className="btn btn--icon"
          aria-label="Back"
          onClick={() => {
            hapticTap();
            onCancel();
          }}
        >
          <ChevronLeft size={22} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      <div
        style={{
          flex: 1,
          maxWidth: '480px',
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '20px',
        }}
      >
        <div className="hero-badge" style={{ width: '56px', height: '56px', borderRadius: '16px' }} aria-hidden="true">
          <Camera size={28} strokeWidth={2.2} />
        </div>

        {status === 'explain' && (
          <>
            <div>
              <h1 id="camera-perm-title" className="t-title-1" style={{ marginBottom: '10px' }}>
                Camera Access
              </h1>
              <p className="t-body t-secondary" style={{ margin: 0 }}>
                Scale Snap uses your rear camera to read digits directly from your scale display.
                Frames stay in memory only and are deleted immediately after reading.
              </p>
            </div>

            <div className="card" style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <ShieldCheck
                size={22}
                strokeWidth={2}
                style={{ color: 'var(--good-text)', flexShrink: 0, marginTop: '2px' }}
                aria-hidden="true"
              />
              <div>
                <div className="t-headline" style={{ marginBottom: '4px' }}>
                  100% On-Device & Private
                </div>
                <p className="t-footnote t-secondary" style={{ margin: 0 }}>
                  No photos are saved to your gallery, files, or IndexedDB, and nothing leaves your
                  device.
                </p>
              </div>
            </div>

            <button
              type="button"
              className="btn btn--prominent btn--block"
              onClick={() => {
                hapticTap();
                onContinue();
              }}
            >
              Continue
            </button>
          </>
        )}

        {status === 'denied' && (
          <>
            <div>
              <h1 id="camera-perm-title" className="t-title-1" style={{ marginBottom: '10px' }}>
                Camera Permission Denied
              </h1>
              <p className="t-body t-secondary" style={{ margin: 0 }}>
                {errorMessage ||
                  'Camera access is blocked for this site. Allow camera access in your browser settings, or enter your reading manually.'}
              </p>
            </div>

            <div className="card stack">
              <div>
                <div className="t-headline" style={{ marginBottom: '4px' }}>
                  Android Chrome
                </div>
                <p className="t-footnote t-secondary" style={{ margin: 0 }}>
                  Tap the site settings icon next to the address bar → Permissions → Camera →
                  Allow, then return and retry.
                </p>
              </div>
              <div style={{ borderTop: '0.5px solid var(--separator)', paddingTop: '12px' }}>
                <div className="t-headline" style={{ marginBottom: '4px' }}>
                  iPhone Safari
                </div>
                <p className="t-footnote t-secondary" style={{ margin: 0 }}>
                  Open Settings → Apps → Safari → Camera (or tap the address bar menu → Website
                  Settings → Camera) and set it to Allow.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                className="btn btn--tinted"
                onClick={() => {
                  hapticTap();
                  onContinue();
                }}
              >
                Try Again
              </button>
              <button
                type="button"
                className="btn btn--prominent"
                onClick={() => {
                  hapticTap();
                  onManualFallback();
                }}
              >
                <PenLine size={18} strokeWidth={2} aria-hidden="true" />
                <span>Enter Manually</span>
              </button>
            </div>
          </>
        )}

        {status === 'unsupported' && (
          <>
            <div>
              <h1 id="camera-perm-title" className="t-title-1" style={{ marginBottom: '10px' }}>
                Camera Unavailable
              </h1>
              <p className="t-body t-secondary" style={{ margin: 0 }}>
                {errorMessage ||
                  'This browser or connection does not expose a live camera. Camera scanning requires HTTPS and a device camera.'}
              </p>
            </div>

            <button
              type="button"
              className="btn btn--prominent btn--block"
              onClick={() => {
                hapticTap();
                onManualFallback();
              }}
            >
              <PenLine size={18} strokeWidth={2} aria-hidden="true" />
              <span>Enter Reading Manually</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
