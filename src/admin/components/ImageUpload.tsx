import { useRef, useState } from 'react';
import { ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { cn } from '../../lib/utils';
import { mediaUrl } from '../lib/supabase';
import { ALLOWED_IMAGE_TYPES, removeImage, uploadImage } from '../lib/hooks';
import { safeImageUrl } from '../../lib/safeUrl';
import { Button } from './ui';

/**
 * Poster / photo uploader backed by Supabase Storage (`media` bucket).
 * Writes are restricted to administrators by storage RLS policies.
 */
export function ImageUpload({
  value,
  url,
  folder,
  label = 'Image',
  hint = 'PNG, JPG, WEBP or GIF · up to 5 MB',
  onChange,
  onError,
  aspect = 'aspect-[16/9]',
}: {
  value: string | null;
  url: string | null;
  folder: 'projects' | 'events' | 'members';
  label?: string;
  hint?: string;
  onChange: (next: { path: string | null; url: string | null }) => void;
  onError: (message: string) => void;
  aspect?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const preview = safeImageUrl(url) || mediaUrl(value);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const previous = value;
      const uploaded = await uploadImage(file, folder);
      onChange({ path: uploaded.path, url: uploaded.url });
      if (previous) void removeImage(previous);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-mono-tech text-[10px] tracking-[0.16em] text-white/55 uppercase">{label}</span>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFile(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          'relative overflow-hidden rounded-xl border border-dashed transition-colors',
          dragging ? 'border-violet/70 bg-violet/8' : 'border-white/12 bg-black/30'
        )}
      >
        {preview ? (
          <div className={cn('group relative w-full', aspect)}>
            <img src={preview} alt={label} className="size-full object-cover" />
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/70 opacity-0 transition-opacity group-hover:opacity-100">
              <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()} loading={uploading}>
                Replace
              </Button>
              <Button
                size="sm"
                variant="danger"
                icon={<Trash2 className="size-3.5" />}
                onClick={() => {
                  if (value) void removeImage(value);
                  onChange({ path: null, url: null });
                }}
              >
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex w-full flex-col items-center justify-center gap-2 px-4 py-8 text-center"
          >
            {uploading ? (
              <Loader2 className="size-5 animate-spin text-violet-soft" />
            ) : (
              <div className="flex size-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                <ImageIcon className="size-4 text-white/40" />
              </div>
            )}
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-white/70">
              <Upload className="size-3" /> {uploading ? 'Uploading…' : 'Click or drop an image'}
            </span>
            <span className="text-[10.5px] text-white/30">{hint}</span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={Object.keys(ALLOWED_IMAGE_TYPES).join(',')}
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
      </div>
      {uploading && preview && <span className="text-[11px] text-violet-soft">Uploading…</span>}
    </div>
  );
}
