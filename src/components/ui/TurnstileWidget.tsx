import { useEffect, useRef } from 'react';

type TurnstileOptions = {
  sitekey: string;
  theme: 'dark';
  action: 'public-form';
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<TurnstileApi> | undefined;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`);
    const script = existing ?? document.createElement('script');
    let settled = false;

    const cleanup = () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };
    const onLoad = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('Turnstile loaded without its API.'));
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Could not load bot verification.'));
    };

    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    if (!existing) {
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      document.head.appendChild(script);
    }

    // Covers a cached script that completed between the initial check and listeners.
    if (window.turnstile) onLoad();
  }).catch((error: unknown) => {
    scriptPromise = undefined;
    throw error;
  });

  return scriptPromise;
}

const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '';

/**
 * Optional Cloudflare challenge for public submissions. It renders only when a
 * public site key is configured; the matching secret must also be set on the
 * Supabase Edge Function before enabling the key in a deployment.
 */
export default function TurnstileWidget({
  onToken,
  resetKey = 0,
}: {
  onToken: (token: string) => void;
  resetKey?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;
    let api: TurnstileApi | undefined;
    let widgetId: string | undefined;

    onToken('');
    void loadTurnstile()
      .then((loadedApi) => {
        if (cancelled || !containerRef.current) return;
        api = loadedApi;
        widgetId = api.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          action: 'public-form',
          callback: onToken,
          'expired-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        });
        widgetIdRef.current = widgetId;
      })
      .catch(() => onToken(''));

    return () => {
      cancelled = true;
      if (api && widgetId) api.remove(widgetId);
      if (widgetIdRef.current === widgetId) widgetIdRef.current = null;
    };
  }, [onToken, resetKey]);

  if (!siteKey) return null;
  return <div ref={containerRef} className="flex min-h-[65px] justify-center overflow-hidden" aria-label="Bot verification" />;
}
