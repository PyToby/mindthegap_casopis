import type { APIRoute } from 'astro';
import { createDiscussionMessage } from '../../../lib/discussion';
import { field, readFormData, safeNext, withQuery } from '../../../lib/forms';
import { rateKey, rateLimit } from '../../../lib/rateLimit';

const postJson = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const json = request.headers.get('x-requested-with') === 'fetch';
  let next = '/';
  let limited = false;
  try {
    const fd = await readFormData(request, 16 * 1024);
    next = safeNext(field(fd, 'next'), '/');
    const user = locals.user;
    if (!user) {
      if (json) return postJson({ error: 'Nejdřív se přihlas.' }, 401);
      return redirect(`/prihlasit/${encodeURIComponent(next)}`);
    }
    if (!(await rateLimit(rateKey(locals.clientIp, 'discussion', user.id), 10, 60_000))) {
      limited = true;
      throw new Error('Příliš mnoho zpráv. Zkus to za chvíli.');
    }
    const articleId = Number(field(fd, 'articleId'));
    if (!Number.isInteger(articleId) || articleId <= 0) throw new Error('Chybí článek.');
    const parentRaw = field(fd, 'parentId');
    const parentId = parentRaw ? Number(parentRaw) : null;
    if (parentId != null && (!Number.isInteger(parentId) || parentId <= 0)) {
      throw new Error('Neplatná odpověď.');
    }
    const message = await createDiscussionMessage({
      articleId,
      userId: user.id,
      body: field(fd, 'body'),
      parentId,
    });
    if (json) return postJson({ ok: true, message });
    return redirect(`${next.split('#')[0].split('?')[0]}#diskuze`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Zprávu se nepodařilo uložit.';
    if (json) return postJson({ error: message }, limited ? 429 : 400);
    return redirect(withQuery(next, 'error', message));
  }
};
