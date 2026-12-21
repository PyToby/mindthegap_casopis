import { eq, isNull, and, or } from 'drizzle-orm';
import { db, closeDb } from './index';
import { adminGrants, users } from './schema';

const MAIN_ADMINS = ['toby.radkovsky@gmail.com', 'ucet1.random@gmail.com'];

async function main() {
  // Existing admins become tier 2 (main admins).
  await db
    .update(users)
    .set({ adminRole: 'admin', isAdmin: true })
    .where(and(eq(users.isAdmin, true), isNull(users.adminRole)));

  for (const email of MAIN_ADMINS) {
    await db
      .insert(adminGrants)
      .values({ email, role: 'admin' })
      .onConflictDoUpdate({ target: adminGrants.email, set: { role: 'admin', updatedAt: new Date() } });
    await db
      .update(users)
      .set({ adminRole: 'admin', isAdmin: true, updatedAt: new Date() })
      .where(eq(users.email, email));
  }

  const rows = await db
    .select({ email: users.email, role: users.adminRole })
    .from(users)
    .where(or(eq(users.adminRole, 'admin'), eq(users.adminRole, 'editor')));
  const grants = await db.select({ email: adminGrants.email, role: adminGrants.role }).from(adminGrants);
  console.log('Admin accounts:', rows);
  console.log('Admin e-mail grants:', grants);
  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  await closeDb();
  process.exit(1);
});
