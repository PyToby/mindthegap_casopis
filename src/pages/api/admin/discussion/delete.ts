import type { APIRoute } from 'astro';
import { deleteDiscussionMessage } from '../../../../lib/discussion';
import { field, readFormData, withQuery } from '../../../../lib/forms';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const user = locals.user;
  if (!user?.adminRole) {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  try {
    const fd = await readFormData(request, 4 * 1024);
    const messageId = Number(field(fd, 'messageId'));
    if (!Number.isInteger(messageId) || messageId <= 0) throw new Error('Chybí zpráva.');
    const result = await deleteDiscussionMessage(messageId, {
      id: user.id,
      adminRole: user.adminRole,
    });
    const label = result.removed === 1 ? 'Smazána 1 zpráva.' : `Smazáno ${result.removed} zpráv.`;
    return redirect(withQuery('/redakce/discussion', 'saved', label));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Zprávu se nepodařilo smazat.';
    return redirect(withQuery('/redakce/discussion', 'error', message));
  }
};
