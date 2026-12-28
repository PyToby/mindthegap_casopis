import type { APIRoute } from 'astro';
import { field, readFormData, withQuery } from '../../../../lib/forms';
import { deleteArticle } from '../../../../lib/adminSave';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const user = locals.user;
  if (!user?.adminRole) {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  try {
    const fd = await readFormData(request, 4 * 1024);
    const slug = field(fd, 'slug');
    await deleteArticle(slug, { id: user.id, email: user.email, adminRole: user.adminRole });
    return redirect(withQuery('/redakce/draft', 'saved', 'Článek je smazaný.'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Článek se nepodařilo smazat.';
    return redirect(withQuery('/redakce/draft', 'error', message));
  }
};
