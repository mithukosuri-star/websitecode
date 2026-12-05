import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Share, X } from 'lucide-react';

/**
 * Floating "Install app" pill for the public site.
 *
 * Mobile browsers never surface installs in an obvious place:
 *  - iOS (Safari) has NO automatic install prompt at all — the only way in is
 *    Share → "Add to Home Screen", so we show that hint explicitly.
 *  - Android Chrome/Edge fire `beforeinstallprompt`, but the auto popup is
 *    heuristics-gated and often never appears; we capture the event and expose
 *    a real button that opens the native install dialog.
 *
 * The prompt event is captured at module scope so it is never missed while the
 * intro preloader is still running. Once installed (standalone display mode) or
 * dismissed, the pill stays hidden.
 */

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
    appinstalled: Event;
  }
}

const DISMISS_KEY = 'coderclub-pwa-install-dismissed';

let capturedPrompt: BeforeInstallPromptEvent | null = null;
let listeners: Array<(e: BeforeInstallPromptEvent | null) => void> = [];

// Register at import time (not in an effect): beforeinstallprompt usually fires
// seconds after page load, often before this component ever mounts.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    capturedPrompt = event;
    listeners.forEach((fn) => fn(capturedPrompt));
  });
  window.addEventListener('appinstalled', () => {
    capturedPrompt = null;
    listeners.forEach((fn) => fn(null));
    try {
      localStorage.setItem(DISMISS_KEY, 'installed');
    } catch {
      /* storage unavailable — fine */
    }
  });
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    // iOS Safari sets navigator.standalone when launched from the home screen.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    // iPadOS 13+ masquerades as Macintosh but is touch-first.
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  );
}

export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(capturedPrompt);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) != null;
    } catch {
      return false;
    }
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    listeners.push(setPromptEvent);
    return () => {
      listeners = listeners.filter((fn) => fn !== setPromptEvent);
    };
  }, []);

  // Delay the entrance so it doesn't compete with the intro/handoff.
  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 1500);
    return () => window.clearTimeout(t);
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, 'dismissed');
    } catch {
      /* storage unavailable — fine */
    }
  };

  const install = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setPromptEvent(null);
    } else {
      dismiss();
    }
  };

  const showIosHint = isIos() && !isStandalone();
  const showInstallButton = !!promptEvent && !isStandalone();
  const visible = !dismissed && !isStandalone() && (showInstallButton || showIosHint) && mounted;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="fixed right-4 bottom-4 z-50 flex items-center gap-1 rounded-full border border-white/10 bg-ink-2/85 py-1.5 pr-1.5 pl-4 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md sm:right-5 sm:bottom-5"
        >
          {showInstallButton ? (
            <button
              type="button"
              onClick={install}
              className="group inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-medium tracking-wide text-ink transition-transform duration-300 hover:scale-[1.03]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install app</span>
            </button>
          ) : (
            <span className="flex items-center gap-2 pr-2 font-mono-tech text-[11px] tracking-[0.06em] text-white/70">
              <Share className="h-3.5 w-3.5 shrink-0 text-violet-soft" />
              <span>
                Install: tap <span className="text-white">Share</span> →{' '}
                <span className="text-white">Add to Home Screen</span>
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss install hint"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
