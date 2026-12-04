/**
 * URL allowlisting for values rendered into `href`, `src`, or `window.open`.
 *
 * React escapes text nodes, but URLs still execute in the browser's URL parser.
 * Blocking non-HTTP(S) schemes (javascript:, data:, vbscript:, file:) at every
 * rendering boundary prevents stored XSS from exfiltrating admin session tokens.
 */

// Strip ASCII control chars, zero-width characters and Unicode whitespace that
// browsers or URL parsers may ignore inside schemes (e.g. "java\u0000script:").
// eslint-disable-next-line no-control-regex
const OBFUSCATION_CHARS = /[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]/g;

function compactSchemeProbe(raw: string): string {
  return raw.replace(OBFUSCATION_CHARS, '');
}

/**
 * Returns a safe external http(s) URL, or null when invalid/unsafe.
 * Bare domains such as `github.com/user` are normalized to `https://...` only
 * when `allowBareDomain` is set (used for member social handles/URLs).
 */
export function safeExternalUrl(
  raw: string | null | undefined,
  options: { allowBareDomain?: boolean; allowHttp?: boolean } = {}
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const probe = compactSchemeProbe(trimmed);
  if (/^[a-z][a-z0-9+.-]*:/i.test(probe) && !/^https?:\/\//i.test(probe)) {
    return null;
  }
  if (probe.startsWith('//') || probe.startsWith('\\\\')) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(probe)) {
    if (!options.allowBareDomain) return null;
    if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::\d{1,5})?(?:[/?#]|$)/i.test(probe)) return null;
    candidate = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && !(options.allowHttp && parsed.protocol === 'http:')) {
      return null;
    }
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Returns a safe image source: same-origin absolute path (`/team/a.webp`) or an
 * `https://` URL. Protocol-relative URLs and SVG data URIs are rejected.
 */
export function safeImageUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const probe = compactSchemeProbe(trimmed);

  if (probe.startsWith('/') && !probe.startsWith('//') && !probe.startsWith('/\\')) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}

/** Validates an email address for `mailto:` without allowing header injection. */
export function safeMailto(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim();
  if (email.length > 160 || /[\r\n]/.test(raw)) return null;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) return null;
  return `mailto:${email}`;
}

/** Only allow safe slug identifiers inside SVG `url(#id)` references. */
export function safeDomToken(raw: string | null | undefined, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(trimmed) ? trimmed : fallback;
}
