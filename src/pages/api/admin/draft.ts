import type { APIRoute } from 'astro';
import { field, readFormData, withQuery } from '../../../lib/forms';
import { editDraft, publishDraft, rejectDraft } from '../../../lib/adminSave';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const user = locals.user;
  if (!user?.adminRole) {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  try {
    const fd = await readFormData(request, 20 * 1024 * 1024);
    const action = field(fd, 'action');
    const id = Number(field(fd, 'draftId'));
    if (!id) throw new Error('Návrh neexistuje.');
    if (action === 'save') {
      await editDraft(id, fd, { id: user.id, email: user.email, adminRole: user.adminRole });
      return redirect(withQuery('/redakce/draft', 'saved', 'Návrh je uložený.'));
    }
    if (action === 'publish') {
      await publishDraft(id, { id: user.id, email: user.email, adminRole: user.adminRole });
      return redirect(withQuery('/redakce/draft', 'saved', 'Návrh je zveřejněný.'));
    }
    if (action === 'reject') {
      await rejectDraft(id, { id: user.id, email: user.email, adminRole: user.adminRole });
      return redirect(withQuery('/redakce/draft', 'saved', 'Návrh je smazaný.'));
    }
    throw new Error('Neznámá akce.');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Návrh se nepodařilo vyřídit.';
    return redirect(withQuery('/redakce/draft', 'error', message));
  }
};
