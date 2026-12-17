/**
 * Supabase connection strings use sslmode=require. In pg 8.23 that verifies the
 * server certificate against public CAs, but Supabase's pooler uses its own CA.
 * Adding uselibpqcompat=true makes require behave like libpq (encrypt, no verify).
 */
export function normalizeDbUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname;
    const isSupabase =
      host.endsWith('.supabase.co') ||
      host.endsWith('.supabase.com') ||
      host.endsWith('.pooler.supabase.com');
    if (
      isSupabase &&
      u.searchParams.get('sslmode') === 'require' &&
      !u.searchParams.has('uselibpqcompat')
    ) {
      u.searchParams.set('uselibpqcompat', 'true');
    }
    return u.toString();
  } catch {
    return url;
  }
}
