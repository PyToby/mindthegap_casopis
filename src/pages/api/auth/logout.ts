import type { APIRoute } from 'astro';
import { destroySession } from '../../../lib/auth';

export const POST: APIRoute = async ({ cookies, redirect }) => {
  await destroySession(cookies);
  cookies.delete('mtg_nl', { path: '/' });
  return redirect('/');
};
