export interface ParsedGoogleForm {
  /** True when the input is blank/whitespace (meaning no Google Form attached). */
  empty: boolean;
  /** True when empty OR a valid Google Form URL / iframe embed snippet. */
  valid: boolean;
  /** Clean canonical URL to persist in the database (null when empty or invalid). */
  normalizedUrl: string | null;
  /** Embeddable `docs.google.com/forms/.../viewform?embedded=true` URL, or null for `forms.gle` short links. */
  embedUrl: string | null;
  /** Direct responder URL suitable for opening in a new browser tab. */
  externalUrl: string | null;
  /** Best URL for the administrator to open the form / check responses. */
  adminResponsesUrl: string | null;
  /** True when the pasted link was a `/edit` or `#responses` editor URL that we converted to `/viewform`. */
  convertedFromEdit: boolean;
  /** True when the link is a `forms.gle` short URL (opens in a new tab rather than an iframe). */
  isShortLink: boolean;
  /** Human-readable validation message when `valid === false`. */
  error?: string;
}

const INVALID_RESULT = (error: string): ParsedGoogleForm => ({
  empty: false,
  valid: false,
  normalizedUrl: null,
  embedUrl: null,
  externalUrl: null,
  adminResponsesUrl: null,
  convertedFromEdit: false,
  isShortLink: false,
  error,
});

const DEFAULT_ERROR =
  'Paste a valid Google Form link (docs.google.com/forms/… or forms.gle/…) or its <iframe> embed code.';

/**
 * Parses a Google Form link or `<iframe src="...">` embed snippet pasted by an admin.
 * Supports:
 *   - Responder links (`https://docs.google.com/forms/d/e/.../viewform?usp=sf_link`)
 *   - Google Workspace responder links (`https://docs.google.com/a/<domain>/forms/d/e/.../viewform`)
 *   - Editor links (`https://docs.google.com/forms/d/.../edit` or `#responses`)
 *   - Short links (`https://forms.gle/...`)
 *   - Full `<iframe src="https://docs.google.com/forms/.../viewform?embedded=true">...</iframe>` HTML
 */
export function parseGoogleFormInput(rawInput: string | null | undefined): ParsedGoogleForm {
  const raw = (rawInput ?? '').trim();
  if (!raw) {
    return {
      empty: true,
      valid: true,
      normalizedUrl: null,
      embedUrl: null,
      externalUrl: null,
      adminResponsesUrl: null,
      convertedFromEdit: false,
      isShortLink: false,
    };
  }

  // Extract `src` if the user pasted an `<iframe ...>` embed snippet from Google Forms.
  let candidate = raw;
  if (/^<iframe\b/i.test(candidate) || /<iframe\b[^>]*\bsrc=/i.test(candidate)) {
    const srcMatch = candidate.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const extracted = srcMatch?.[1] ?? srcMatch?.[2];
    if (!extracted) {
      return INVALID_RESULT('Could not find a valid src="…" URL inside the pasted <iframe> snippet.');
    }
    candidate = extracted.replace(/&amp;/gi, '&').trim();
  }

  // Prepend https:// if the user pasted `forms.gle/...` or `docs.google.com/forms/...` without protocol.
  if (/^(?:docs\.google\.com\/|forms\.gle\/)/i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else if (/^http:\/\/(?:docs\.google\.com\/|forms\.gle\/)/i.test(candidate)) {
    candidate = candidate.replace(/^http:\/\//i, 'https://');
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return INVALID_RESULT(DEFAULT_ERROR);
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return INVALID_RESULT(DEFAULT_ERROR);
  }

  const host = parsed.hostname.toLowerCase();

  // 1. Short link: https://forms.gle/<code...>
  if (host === 'forms.gle') {
    const slug = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!/^[a-zA-Z0-9_-]{5,80}$/.test(slug)) {
      return INVALID_RESULT('That forms.gle short link looks incomplete.');
    }
    const cleanShort = `https://forms.gle/${slug}`;
    return {
      empty: false,
      valid: true,
      normalizedUrl: cleanShort,
      embedUrl: null,
      externalUrl: cleanShort,
      adminResponsesUrl: cleanShort,
      convertedFromEdit: false,
      isShortLink: true,
    };
  }

  // 2. Full Google Forms URL: https://docs.google.com/(a/<domain>/)?forms/d/(e/)?<id>/...
  if (host === 'docs.google.com') {
    const match = parsed.pathname.match(
      /^((?:\/a\/[^/]+)?\/forms\/d\/(e\/)?([a-zA-Z0-9_-]{10,}))(?:\/([^/?#]*))?/
    );
    if (!match) {
      return INVALID_RESULT(DEFAULT_ERROR);
    }

    const basePath = match[1]; // e.g. `/forms/d/e/1FAIpQL...` or `/forms/d/1AbCdEf...`
    const isPublishedEndpoint = Boolean(match[2]); // true when `/d/e/`
    const actionSegment = (match[4] ?? '').toLowerCase();

    const convertedFromEdit =
      actionSegment === 'edit' || parsed.hash.toLowerCase().includes('responses');

    // Keep pre-filled `entry.*` query parameters if the organizer configured any.
    const cleanParams = new URLSearchParams();
    let keptParams = 0;
    parsed.searchParams.forEach((value, key) => {
      if (/^entry\.[a-zA-Z0-9_]{1,40}$/.test(key) && keptParams < 30) {
        cleanParams.append(key, value.slice(0, 500));
        keptParams += 1;
      }
    });

    const responderPath = `${basePath}/viewform`;
    const queryStr = cleanParams.toString();
    const normalizedUrl = `https://docs.google.com${responderPath}${queryStr ? `?${queryStr}` : ''}`;

    const embedParams = new URLSearchParams(cleanParams);
    embedParams.set('embedded', 'true');
    const embedUrl = `https://docs.google.com${responderPath}?${embedParams.toString()}`;

    // If the URL uses the direct form ID (`/forms/d/<ID>`), `/edit#responses` opens Responses directly for the owner.
    // For `/forms/d/e/<PUBLIC_ID>`, opening `/viewform` lets the signed-in form owner click the edit button in Google Forms.
    const adminResponsesUrl = isPublishedEndpoint
      ? normalizedUrl
      : `https://docs.google.com${basePath}/edit#responses`;

    return {
      empty: false,
      valid: true,
      normalizedUrl,
      embedUrl,
      externalUrl: normalizedUrl,
      adminResponsesUrl,
      convertedFromEdit,
      isShortLink: false,
    };
  }

  return INVALID_RESULT(DEFAULT_ERROR);
}
