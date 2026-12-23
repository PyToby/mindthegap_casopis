import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { createSession } from '../../../lib/auth';

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const email = url.searchParams.get('email') || 'toby.radkovsky@gmail.com';
  const user = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
  if (!user) return new Response('no user', { status: 404 });
  await createSession(user.id, cookies);
  return redirect('/redakce');
};