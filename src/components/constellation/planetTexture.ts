import * as THREE from 'three';
import { getInitials } from '../../lib/utils';

const TEXTURE_SIZE = 512;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawPlanetaryMonogram(
  ctx: CanvasRenderingContext2D,
  size: number,
  name: string,
  color: string
) {
  ctx.clearRect(0, 0, size, size);

  // Deep planetary obsidian-violet base with upper-left sun illumination
  const bgGrad = ctx.createRadialGradient(
    size * 0.34,
    size * 0.28,
    size * 0.04,
    size * 0.5,
    size * 0.5,
    size * 0.56
  );
  bgGrad.addColorStop(0, hexToRgba(color, 0.58));
  bgGrad.addColorStop(0.45, '#191030');
  bgGrad.addColorStop(0.82, '#0b0718');
  bgGrad.addColorStop(1, '#06040e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle planetary latitude / meridian bands
  ctx.save();
  ctx.strokeStyle = hexToRgba(color, 0.22);
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.ellipse(
      size * 0.5,
      size * 0.5,
      size * (0.14 * i),
      size * 0.44,
      0.22,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(
      size * 0.5,
      size * 0.5,
      size * 0.44,
      size * (0.12 * i),
      -0.18,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
  ctx.restore();

  // Crisp monogram baked directly onto the planet core
  const initials = getInitials(name);
  ctx.save();
  ctx.fillStyle = '#f5eeff';
  ctx.font = `700 ${Math.round(size * 0.3)}px "Inter Tight", "Inter", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = hexToRgba(color, 0.75);
  ctx.shadowBlur = 24;
  ctx.fillText(initials, size * 0.5, size * 0.52);
  ctx.restore();
}

function drawPlanetaryPhoto(
  ctx: CanvasRenderingContext2D,
  size: number,
  img: HTMLImageElement,
  color: string
) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;

  // Center-crop (`object-fit: cover`) so portraits never distort inside the sphere
  const scale = Math.max(size / iw, size / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) * 0.5;
  // Slight upward bias keeps faces centered comfortably inside the planet
  const dy = (size - dh) * 0.36;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#090613';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, dx, dy, dw, dh);

  // Subtle spherical limb vignette so the portrait sits organically inside the planet atmosphere
  const rimGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.28,
    size * 0.5,
    size * 0.5,
    size * 0.52
  );
  rimGrad.addColorStop(0, 'rgba(0,0,0,0)');
  rimGrad.addColorStop(0.72, 'rgba(9,6,19,0.12)');
  rimGrad.addColorStop(0.92, hexToRgba(color, 0.28));
  rimGrad.addColorStop(1, 'rgba(7,5,15,0.68)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);
}

export function createMemberPlanetTexture({
  name,
  photoUrl,
  color,
  failed,
  onError,
}: {
  name: string;
  photoUrl: string | null;
  color: string;
  failed: boolean;
  onError: (url: string) => void;
}): { texture: THREE.CanvasTexture; dispose: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d')!;

  // Render crisp monogram planet immediately on frame 0
  drawPlanetaryMonogram(ctx, TEXTURE_SIZE, name, color);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  let cancelled = false;

  if (photoUrl && !failed) {
    const img = new Image();
    // Same-origin `/team/...` needs no CORS flag; external `https://` uses anonymous CORS
    if (/^https?:\/\//i.test(photoUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      try {
        drawPlanetaryPhoto(ctx, TEXTURE_SIZE, img, color);
        texture.needsUpdate = true;
      } catch {
        // If an external host lacks CORS headers, keep the monogram planet cleanly
        drawPlanetaryMonogram(ctx, TEXTURE_SIZE, name, color);
        texture.needsUpdate = true;
        onError(photoUrl);
      }
    };
    img.onerror = () => {
      if (cancelled) return;
      onError(photoUrl);
    };
    img.src = photoUrl;
  }

  return {
    texture,
    dispose: () => {
      cancelled = true;
      texture.dispose();
    },
  };
}
