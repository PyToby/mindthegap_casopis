import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { env, IS_CLOUDFLARE } from './env';

/** Directory with uploaded images on Node. Cloudflare Workers has no writable disk. */
export function uploadDir(): string {
  return env('UPLOAD_DIR') || path.join(process.cwd(), 'uploads');
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

/** Uploaded images are always converted to WebP and scaled down to this box. */
export const MAX_IMAGE_DIMENSION = 1600;
export const WEBP_QUALITY = 78;
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
/** Aspect ratio of the article card cover on the homepage (374 × 246 px). */
export const CARD_ASPECT_RATIO = 374 / 246;

/** Crop rectangle as fractions (0..1) of the oriented image width and height. */
export type CropRect = { x: number; y: number; width: number; height: number };

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** Read a normalized crop rectangle from form fields; returns undefined when missing or invalid. */
export function parseCropRect(x: string, y: string, w: string, h: string): CropRect | undefined {
  if (!x || !y || !w || !h) return undefined;
  const [rx, ry, rw, rh] = [x, y, w, h].map(Number);
  if (![rx, ry, rw, rh].every(Number.isFinite)) return undefined;
  if (rw < 0.01 || rh < 0.01) return undefined;
  const nx = clamp01(rx);
  const ny = clamp01(ry);
  const nw = Math.min(rw, 1 - nx);
  const nh = Math.min(rh, 1 - ny);
  if (nw < 0.01 || nh < 0.01) return undefined;
  return { x: nx, y: ny, width: nw, height: nh };
}

type UploadFile = { type: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };

export async function ensureUploadDir(): Promise<void> {
  await mkdir(uploadDir(), { recursive: true });
}

function supabaseProjectUrl(): string | undefined {
  const explicit = env('SUPABASE_URL');
  if (explicit) return explicit.replace(/\/+$/, '');
  // Derive https://<project-ref>.supabase.co from the Supabase database URL.
  const dbUrl = env('DATABASE_URL');
  if (!dbUrl) return undefined;
  try {
    const u = new URL(dbUrl);
    const hostRef = /^db\.([a-z0-9]+)\.supabase\.co$/i.exec(u.hostname)?.[1];
    const userRef = /^postgres\.([a-z0-9]+)$/i.exec(decodeURIComponent(u.username))?.[1];
    const ref = hostRef || (/\.supabase\.(co|com)$/i.test(u.hostname) ? userRef : undefined);
    return ref ? `https://${ref}.supabase.co` : undefined;
  } catch {
    return undefined;
  }
}

/** Options for image compression. Covers force the homepage card ratio; inline article images keep the crop's own ratio. */
export type CompressOptions = { freeAspect?: boolean };

/** Compress an image: auto-rotate by EXIF, fit inside 1600px, crop to the chosen area (default:
 * centre of the largest homepage card ratio area) at ratio 1,52 : 1, and encode as WebP at quality 78.
 * With `freeAspect` the image keeps the chosen crop's aspect ratio (or the original one without a crop). */
export async function compressImage(bytes: Buffer, crop?: CropRect, opts: CompressOptions = {}): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  try {
    const { data, info } = await sharp(bytes)
      .rotate()
      .resize({ width: MAX_IMAGE_DIMENSION, height: MAX_IMAGE_DIMENSION, fit: 'inside', withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    let left = 0;
    let top = 0;
    let width = info.width;
    let height = info.height;
    if (crop) {
      left = Math.min(info.width - 1, Math.max(0, Math.round(crop.x * info.width)));
      top = Math.min(info.height - 1, Math.max(0, Math.round(crop.y * info.height)));
      width = Math.min(info.width - left, Math.max(1, Math.round(crop.width * info.width)));
      height = Math.min(info.height - top, Math.max(1, Math.round(crop.height * info.height)));
    }
    // Force the homepage card ratio, keeping the centre of the chosen area.
    if (!opts.freeAspect) {
      if (width / height > CARD_ASPECT_RATIO) {
        const nw = Math.max(1, Math.round(height * CARD_ASPECT_RATIO));
        left += Math.floor((width - nw) / 2);
        width = nw;
      } else {
        const nh = Math.max(1, Math.round(width / CARD_ASPECT_RATIO));
        top += Math.floor((height - nh) / 2);
        height = nh;
      }
    }
    return await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
      .extract({ left, top, width, height })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    throw new Error('Obrázek se nepodařilo načíst ani převést.');
  }
}

/** Upload a WebP image to the public Supabase Storage bucket. Returns the public URL. */
async function uploadToSupabase(name: string, bytes: Buffer, url: string, key: string, bucket: string): Promise<string> {
  const res = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      'Content-Type': 'image/webp',
      // Supabase Storage reads this as cacheControl in seconds for the public object.
      'cache-control': '31536000',
    },
    body: new Blob([new Uint8Array(bytes)], { type: 'image/webp' }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`Nahrání obrázku do Supabase Storage selhalo (${res.status}). ${detail}`.trim());
  }
  return `${url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${name}`;
}

/**
 * Compress an uploaded image to WebP (max 1600px, quality 78) and store it.
 * Uses Supabase Storage when SUPABASE_SERVICE_ROLE_KEY is set, otherwise local disk on Node.
 * Returns the public URL.
 */
export async function saveUploadedImage(
  file: UploadFile,
  crop?: CropRect,
  opts: CompressOptions = {},
): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Povolené jsou jen obrázky JPG, PNG, WebP a AVIF.');
  }
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Obrázek může mít nejvýše 15 MB.');
  if (IS_CLOUDFLARE) {
    throw new Error(
      'Nahrávání obrázků není na Cloudflare Workers možné. Použij Node server (npm start), kde běží Supabase Storage.',
    );
  }

  const compressed = await compressImage(Buffer.from(await file.arrayBuffer()), crop, opts);
  const name = `${randomUUID()}.webp`;

  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const supabaseUrl = supabaseProjectUrl();
  if (key && supabaseUrl) {
    const bucket = env('SUPABASE_IMAGE_BUCKET') || 'images';
    return uploadToSupabase(name, compressed, supabaseUrl, key, bucket);
  }

  await ensureUploadDir();
  await writeFile(path.join(uploadDir(), name), compressed);
  return `/uploads/${name}`;
}

/** Resolve a file name inside the upload directory safely; returns null on path traversal. */
export function resolveUpload(name: string): string | null {
  const base = path.resolve(uploadDir());
  const target = path.resolve(base, name);
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}
