import type { APIRoute } from 'astro';
import { field, readFormData, withQuery } from '../../../lib/forms';
import { submitAdmin } from '../../../lib/adminSave';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const user = locals.user;
  if (!user?.adminRole) {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  let back = '/redakce/article';
  try {
    const fd = await readFormData(request, 20 * 1024 * 1024);
    const tab = field(fd, 'type');
    back = `/redakce/${['article', 'author', 'term', 'poll'].includes(tab) ? tab : 'article'}`;
    const result = await submitAdmin(tab, fd, {
      id: user.id,
      email: user.email,
      adminRole: user.adminRole,
    });
    return redirect(withQuery(`/redakce/${result.tab}`, 'saved', result.message));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Změny se nepodařilo uložit.';
    return redirect(withQuery(back, 'error', message));
  }
};
