import { useCallback, useRef, useState } from 'react';
import { supabase, errorMessage } from './supabase';

export interface Toast {
  id: number;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info';
}

/** Tiny toast queue — no extra dependency, dismissable, auto-expiring. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);
  const timersRef = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (variant: Toast['variant'], title: string, description?: string) => {
      const id = ++counter.current;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      const timer = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
      timersRef.current.set(id, timer);
    },
    []
  );

  return {
    toasts,
    dismiss,
    success: (title: string, description?: string) => push('success', title, description),
    error: (title: string, description?: string) => push('error', title, description),
    info: (title: string, description?: string) => push('info', title, description),
  };
}

export type ToastApi = ReturnType<typeof useToasts>;

export const ALLOWED_IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
} as const;

type AllowedMime = keyof typeof ALLOWED_IMAGE_TYPES;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Detect raster image type from magic bytes so SVG/HTML/polyglot payloads
 * renamed to `.png` cannot be hosted under the trusted Supabase origin.
 */
export function detectRasterMime(header: Uint8Array): AllowedMime | null {
  if (
    header.length >= 8 &&
    header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47 &&
    header[4] === 0x0d && header[5] === 0x0a && header[6] === 0x1a && header[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    header.length >= 12 &&
    header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 &&
    header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (
    header.length >= 6 &&
    header[0] === 0x47 && header[1] === 0x49 && header[2] === 0x46 &&
    header[3] === 0x38 && (header[4] === 0x37 || header[4] === 0x39) && header[5] === 0x61
  ) {
    return 'image/gif';
  }
  return null;
}

function randomToken(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Upload a verified raster image to the public `media` bucket.
 * Both the client and storage RLS enforce folder prefixes and `is_admin()`.
 */
export async function uploadImage(
  file: File,
  folder: 'projects' | 'events' | 'members'
): Promise<{ path: string; url: string }> {
  if (!['projects', 'events', 'members'].includes(folder)) throw new Error('Invalid upload folder.');
  if (!file || file.size === 0) throw new Error('Please choose an image file.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 5 MB or smaller.');

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detected = detectRasterMime(header);
  if (!detected) {
    throw new Error('Only PNG, JPEG, WebP or GIF images are allowed.');
  }
  if (file.type && file.type !== detected) {
    throw new Error('File contents do not match its declared image type.');
  }

  const ext = ALLOWED_IMAGE_TYPES[detected];
  const path = `${folder}/${Date.now()}-${randomToken()}.${ext}`;

  const { error } = await supabase.storage.from('media').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: detected,
  });
  if (error) throw new Error(errorMessage(error, 'Upload failed.'));

  const { data } = supabase.storage.from('media').getPublicUrl(path);
  return { path, url: data.publicUrl };
}

/** Best-effort removal of a previously uploaded object. */
export async function removeImage(path: string | null | undefined): Promise<void> {
  if (!path) return;
  if (!/^(projects|events|members)\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/.test(path)) return;
  await supabase.storage.from('media').remove([path]);
}
