import type { APIRoute } from 'astro';
import { deleteDiscussionMessage } from '../../../lib/discussion';
import { field, readFormData, safeNext, withQuery } from '../../../lib/forms';

const postJson = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const json = request.headers.get('x-requested-with') === 'fetch';
  let next = '/';
  try {
    const fd = await readFormData(request, 4 * 1024);
    next = safeNext(field(fd, 'next'), '/');
    const user = locals.user;
    if (!user) {
      if (json) return postJson({ error: 'Nejdřív se přihlas.' }, 401);
      return redirect(`/prihlasit/${encodeURIComponent(next)}`);
    }
    const messageId = Number(field(fd, 'messageId'));
    if (!Number.isInteger(messageId) || messageId <= 0) throw new Error('Chybí zpráva.');
    const result = await deleteDiscussionMessage(messageId, {
      id: user.id,
      adminRole: user.adminRole,
    });
    if (json) return postJson({ ok: true, ...result });
    return redirect(`${next.split('#')[0].split('?')[0]}#diskuze`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Zprávu se nepodařilo smazat.';
    if (json) return postJson({ error: message }, 400);
    return redirect(withQuery(next, 'error', message));
  }
};
