import type { TeamPerson } from '../data/clubData';

/** A member row as rendered on the public team section. */
export interface PublicMember extends TeamPerson {
  bio?: string;
}

/** Public media URL for either a stored Supabase path or a bundled asset. */
export function resolvePhoto(photo: string | undefined): string | undefined {
  if (!photo) return undefined;
  if (/^https?:\/\//i.test(photo) || photo.startsWith('/')) return photo;
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!base) return undefined;
  return `${base}/storage/v1/object/public/media/${photo.replace(/^\/+/, '')}`;
}
