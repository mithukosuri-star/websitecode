import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  JOIN_MODAL_EVENT,
  type OpenJoinModalPayload,
} from '../lib/joinModal';
import type { JoinModalRequest } from './JoinClubModal';

/**
 * Code-split entry point for the membership application dialog.
 *
 * The dialog (form markup + the dart-send button + the Turnstile loader) is
 * ~45 kB of JS that a first-time visitor does not need until they actually press
 * a "Join" button, so it is kept out of the initial bundle.
 *
 * The click that opens it fires a window event. Because the lazy chunk is not
 * loaded yet, the event would be missed, so this wrapper listens first, mounts
 * the dialog, and hands the pending open request down as a prop. Once mounted,
 * the dialog's own listener takes over for every later open.
 */
const JoinClubModal = lazy(() =>
  import('./JoinClubModal').then((m) => ({ default: m.JoinClubModal }))
);

export function LazyJoinClubModal() {
  const [mounted, setMounted] = useState(false);
  const [request, setRequest] = useState<JoinModalRequest | undefined>(undefined);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = mounted;
  }, [mounted]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      // After the first mount the dialog handles its own events.
      if (mountedRef.current) return;
      mountedRef.current = true;
      setRequest({
        payload: (e as CustomEvent<OpenJoinModalPayload | undefined>).detail,
        nonce: Date.now(),
      });
      setMounted(true);
    };
    window.addEventListener(JOIN_MODAL_EVENT, onOpen);
    return () => window.removeEventListener(JOIN_MODAL_EVENT, onOpen);
  }, []);

  if (!mounted) return null;

  return (
    <Suspense fallback={null}>
      <JoinClubModal initialRequest={request} />
    </Suspense>
  );
}
