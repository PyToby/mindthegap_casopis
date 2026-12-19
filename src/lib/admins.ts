import { asc, eq, isNotNull } from 'drizzle-orm';
import { db } from '../db';
import { adminGrants, users } from '../db/schema';

export type AdminRole = 'editor' | 'admin';

export function asAdminRole(value: unknown): AdminRole | null {
  return value === 'editor' || value === 'admin' ? value : null;
}

export function roleLabel(role: unknown): string {
  const r = asAdminRole(role);
  if (r === 'admin') return 'Hlavní admin';
  if (r === 'editor') return 'Redaktor';
  return '—';
}

/** Apply an email grant to an existing users row. Returns the resulting role. */
export async function syncRoleFromGrant(email: string, current: AdminRole | null): Promise<AdminRole | null> {
  const normalized = email.toLowerCase();
  const grant = (
    await db.select().from(adminGrants).where(eq(adminGrants.email, normalized)).limit(1)
  )[0];
  const grantRole = grant ? asAdminRole(grant.role) : null;
  if (grantRole && grantRole !== current) {
    await db
      .update(users)
      .set({ adminRole: grantRole, isAdmin: true, updatedAt: new Date() })
      .where(eq(users.email, normalized));
    return grantRole;
  }
  return current;
}

export async function findGrantRole(email: string): Promise<AdminRole | null> {
  const normalized = email.toLowerCase();
  const grant = (
    await db.select().from(adminGrants).where(eq(adminGrants.email, normalized)).limit(1)
  )[0];
  return grant ? asAdminRole(grant.role) : null;
}

export async function setAdminGrant(
  email: string,
  role: AdminRole,
  grantedById: string | null,
): Promise<void> {
  const normalized = email.toLowerCase();
  await db
    .insert(adminGrants)
    .values({ email: normalized, role, grantedById })
    .onConflictDoUpdate({
      target: adminGrants.email,
      set: { role, grantedById, updatedAt: new Date() },
    });
  await db
    .update(users)
    .set({ adminRole: role, isAdmin: true, updatedAt: new Date() })
    .where(eq(users.email, normalized));
}

export async function removeAdminGrant(email: string): Promise<void> {
  const normalized = email.toLowerCase();
  await db.delete(adminGrants).where(eq(adminGrants.email, normalized));
  await db
    .update(users)
    .set({ adminRole: null, isAdmin: false, updatedAt: new Date() })
    .where(eq(users.email, normalized));
}

export async function listAdminGrants() {
  const grants = await db.select().from(adminGrants).orderBy(asc(adminGrants.email));
  const staff = await db
    .select({ id: users.id, email: users.email, username: users.username, adminRole: users.adminRole })
    .from(users)
    .where(isNotNull(users.adminRole))
    .orderBy(asc(users.email));
  return { grants, staff };
}
