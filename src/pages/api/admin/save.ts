import type { APIRoute } from 'astro';
import { field, withQuery } from '../../../lib/forms';
import { saveAdmin } from '../../../lib/adminSave';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const fd = await request.formData();
  const tab = field(fd, 'type');
  const back = `/redakce/${['article', 'author', 'term', 'poll'].includes(tab) ? tab : 'article'}`;
  if (!locals.user?.isAdmin) {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  try {
    const type = await saveAdmin(fd);
    return redirect(withQuery(`/redakce/${type}`, 'saved', 'Změny jsou uložené.'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Změny se nepodařilo uložit.';
    return redirect(withQuery(back, 'error', message));
  }
};
