export function field(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === 'string' ? v.trim() : '';
}

export function checked(fd: FormData, name: string): boolean {
  return fd.get(name) != null;
}

/** Only allow same-site relative paths as redirect targets. */
export function safeNext(next: string, fallback = '/'): string {
  if (!next) return fallback;
  if (next === 'anketa') return '/anketa';
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next;
}

export function withQuery(path: string, key: string, message: string, hash = ''): string {
  const clean = path.split('?')[0].split('#')[0];
  return `${clean}?${key}=${encodeURIComponent(message)}${hash}`;
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 180;
}
