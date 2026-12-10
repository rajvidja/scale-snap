import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'scale_snap_install_dismissed_v1';

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isWebkit = /WebKit/i.test(ua);
  const isCriOS = /CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isWebkit && !isCriOS;
}

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || dismissed) return null;

  const showIosHint = isIosSafari() && !deferredPrompt;
  if (!deferredPrompt && !showIosHint) return null;

  const handleDismiss = () => {
    hapticTap();
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    hapticTap();
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  };

  return (
    <section className="card" aria-label="Install Scale Snap">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ flex: 1 }}>
          <h2 className="t-headline" style={{ marginBottom: '4px' }}>
            {deferredPrompt ? 'Install Scale Snap' : 'Add to Home Screen'}
          </h2>
          {deferredPrompt ? (
            <p className="t-footnote t-secondary" style={{ margin: '0 0 12px' }}>
              Install for full-screen launch, faster offline OCR, and home-screen access.
            </p>
          ) : (
            <p className="t-footnote t-secondary" style={{ margin: 0 }}>
              Tap <Share size={14} strokeWidth={2} style={{ verticalAlign: '-2px' }} aria-hidden="true" />{' '}
              <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
            </p>
          )}
          {deferredPrompt && (
            <button type="button" className="btn btn--tinted" onClick={handleInstall}>
              <Download size={18} strokeWidth={2} aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}
        </div>
        <button
          type="button"
          className="btn btn--icon"
          style={{ background: 'var(--bg)' }}
          aria-label="Dismiss install prompt"
          onClick={handleDismiss}
        >
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
