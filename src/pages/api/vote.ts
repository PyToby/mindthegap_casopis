import type { APIRoute } from 'astro';
import { db } from '../../db';
import { pollVotes } from '../../db/schema';
import { getCurrentWeekPoll } from '../../lib/content';
import { field, readFormData, safeNext, withQuery } from '../../lib/forms';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  let next = '/anketa';
  const user = locals.user;
  try {
    const fd = await readFormData(request, 4 * 1024);
    next = safeNext(field(fd, 'next'), '/anketa');
    if (!user) throw new Error('Nejdřív se přihlas.');
    const poll = await getCurrentWeekPoll(user.id);
    if (!poll || !poll.isOpen) throw new Error('Žádná anketa právě neběží.');
    if (poll.mine != null) throw new Error('Už jsi hlasoval.');
    const optionId = Number(field(fd, 'choice'));
    if (!poll.options.some((o) => o.id === optionId)) throw new Error('Vyber platnou možnost.');
    const inserted = await db
      .insert(pollVotes)
      .values({ pollId: poll.id, optionId, userId: user.id })
      .onConflictDoNothing()
      .returning({ id: pollVotes.id });
    if (inserted.length === 0) throw new Error('Už jsi hlasoval.');
    return redirect(`${next.split('#')[0]}#vote`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Hlas se nepodařilo uložit.';
    return redirect(withQuery(next, 'error', message));
  }
};
