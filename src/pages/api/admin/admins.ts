import type { APIRoute } from 'astro';
import { field, isEmail, readFormData, withQuery } from '../../../lib/forms';
import { asAdminRole, removeAdminGrant, setAdminGrant } from '../../../lib/admins';

export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const user = locals.user;
  if (user?.adminRole !== 'admin') {
    return redirect(withQuery('/redakce', 'error', 'Chybí oprávnění.'));
  }
  try {
    const fd = await readFormData(request, 4 * 1024);
    const action = field(fd, 'action') || 'add';
    const email = field(fd, 'email').toLowerCase();
    if (!isEmail(email)) throw new Error('Zadej platný e-mail.');
    if (email === user.email.toLowerCase()) {
      throw new Error('Svoji vlastní roli nemůžeš změnit ani odebrat.');
    }
    if (action === 'remove') {
      await removeAdminGrant(email);
      return redirect(withQuery('/redakce/admins', 'saved', 'Role je odebraná.'));
    }
    const role = asAdminRole(field(fd, 'role'));
    if (!role) throw new Error('Vyber roli.');
    await setAdminGrant(email, role, user.id);
    return redirect(withQuery('/redakce/admins', 'saved', 'Role je uložená.'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Role se nepodařilo uložit.';
    return redirect(withQuery('/redakce/admins', 'error', message));
  }
};
