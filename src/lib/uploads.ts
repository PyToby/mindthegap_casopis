import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from './env';

export const UPLOAD_DIR = env('UPLOAD_DIR') || path.join(process.cwd(), 'uploads');

const EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export async function ensureUploadDir(): Promise<void> {
  await mkdir(UPLOAD_DIR, { recursive: true });
}

/** Save an uploaded image to the persistent volume. Returns the public URL path. */
export async function saveUploadedImage(file: { type: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<string> {
  const ext = EXT[file.type];
  if (!ext) throw new Error('Povolené jsou jen obrázky JPG, PNG a WebP.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Obrázek může mít nejvýše 2 MB.');
  await ensureUploadDir();
  const name = `${randomUUID()}${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return `/uploads/${name}`;
}

/** Resolve a file name inside UPLOAD_DIR safely; returns null on path traversal. */
export function resolveUpload(name: string): string | null {
  const base = path.resolve(UPLOAD_DIR);
  const target = path.resolve(base, name);
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}
