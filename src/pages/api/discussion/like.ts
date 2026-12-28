import type { APIRoute } from 'astro';
import { toggleDiscussionLike } from '../../../lib/discussion';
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
    const fd = await readFormData(request, 4 * 1024);
    next = safeNext(field(fd, 'next'), '/');
    const user = locals.user;
    if (!user) {
      if (json) return postJson({ error: 'Nejdřív se přihlas.' }, 401);
      return redirect(`/prihlasit/${encodeURIComponent(next)}`);
    }
    if (!(await rateLimit(rateKey(locals.clientIp, 'discussion-like', user.id), 60, 60_000))) {
      limited = true;
      throw new Error('Příliš mnoho lajků. Zkus to za chvíli.');
    }
    const messageId = Number(field(fd, 'messageId'));
    if (!Number.isInteger(messageId) || messageId <= 0) throw new Error('Chybí zpráva.');
    const result = await toggleDiscussionLike(messageId, user.id);
    if (json) return postJson({ ok: true, ...result });
    return redirect(`${next.split('#')[0].split('?')[0]}#diskuze`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lajk se nepodařilo uložit.';
    if (json) return postJson({ error: message }, limited ? 429 : 400);
    return redirect(withQuery(next, 'error', message));
  }
};
