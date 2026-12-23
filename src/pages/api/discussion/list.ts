import type { APIRoute } from 'astro';
import { getDiscussionMessages } from '../../../lib/discussion';

const getJson = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export const GET: APIRoute = async ({ url, locals }) => {
  const articleId = Number(url.searchParams.get('articleId') ?? '');
  if (!Number.isInteger(articleId) || articleId <= 0) {
    return getJson({ error: 'Chybí článek.' }, 400);
  }
  const beforeRaw = url.searchParams.get('before');
  const beforeId = beforeRaw ? Number(beforeRaw) : null;
  if (beforeId != null && (!Number.isInteger(beforeId) || beforeId <= 0)) {
    return getJson({ error: 'Neplatná stránka.' }, 400);
  }
  try {
    const view = await getDiscussionMessages(articleId, locals.user?.id ?? null, { beforeId });
    return getJson({ ok: true, ...view });
  } catch {
    return getJson({ error: 'Zprávy se nepodařilo načíst.' }, 500);
  }
};
