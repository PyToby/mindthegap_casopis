import type { APIRoute } from 'astro';
import { db } from '../../../db';
import { images } from '../../../db/schema';
import { field, readFormData } from '../../../lib/forms';
import { parseCropRect, saveUploadedImage } from '../../../lib/uploads';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** Upload an image for the article body (inline). Keeps the crop's own aspect ratio. */
export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user?.adminRole) return json({ error: 'Chybí oprávnění.' }, 403);
  try {
    const fd = await readFormData(request, 20 * 1024 * 1024);
    const photo = fd.get('image');
    if (!photo || typeof photo === 'string' || photo.size === 0) throw new Error('Vyber obrázek.');
    const alt = field(fd, 'alt').replace(/\s+/g, ' ').slice(0, 200);
    const crop = parseCropRect(field(fd, 'cropX'), field(fd, 'cropY'), field(fd, 'cropW'), field(fd, 'cropH'));
    const url = await saveUploadedImage(photo, crop, { freeAspect: true });
    await db.insert(images).values({ kind: 'inline', url, alt });
    return json({ url, alt });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Obrázek se nepodařilo nahrát.';
    return json({ error: message }, 400);
  }
};
