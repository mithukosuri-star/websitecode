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

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (variant: Toast['variant'], title: string, description?: string) => {
      const id = ++counter.current;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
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

/**
 * Upload an image to the public `media` bucket.
 * The bucket only accepts image mime types up to 5 MB, and storage RLS rejects
 * writes from non-admins — enforced by the database, not by this function.
 */
export async function uploadImage(
  file: File,
  folder: 'projects' | 'events' | 'members'
): Promise<{ path: string; url: string }> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || 'jpg'}`;

  const { error } = await supabase.storage.from('media').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error(errorMessage(error, 'Upload failed.'));

  const { data } = supabase.storage.from('media').getPublicUrl(path);
  return { path, url: data.publicUrl };
}

/** Best-effort removal of a previously uploaded object. */
export async function removeImage(path: string | null | undefined): Promise<void> {
  if (!path) return;
  await supabase.storage.from('media').remove([path]);
}
