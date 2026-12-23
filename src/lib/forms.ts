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

/** Parse a form body and reject it when it is larger than maxBytes. */
export async function readFormData(request: Request, maxBytes = 64 * 1024): Promise<FormData> {
  const declared = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error('Požadavek je příliš velký.');
  }
  if (!request.body) return request.formData();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('Požadavek je příliš velký.');
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const type = request.headers.get('content-type') ?? '';
  return new Response(body, { headers: { 'content-type': type } }).formData();
}
