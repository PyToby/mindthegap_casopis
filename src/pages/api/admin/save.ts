import type { APIRoute } from 'astro';
import { field, withQuery } from '../../../lib/forms';
import { submitAdmin } from '../../../lib/adminSave';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const user = locals.user;
  const fd = await request.formData();
  const tab = field(fd, 'type');
  const back = `/redakce/${['article', 'author', 'term', 'poll'].includes(tab) ? tab : 'article'}`;
  if (!user?.adminRole) {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  try {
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
