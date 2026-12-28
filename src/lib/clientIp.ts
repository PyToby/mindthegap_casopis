import { env } from './env';

export type ProxyConfig = {
  /** Header set by the verified reverse proxy, e.g. `x-forwarded-for` or `x-real-ip`. */
  header: string;
  /** Number of trusted proxy hops in front of the app (used for X-Forwarded-For chains). */
  hops: number;
};

/** Read the trusted-proxy configuration. Without it, forwarded headers are ignored. */
export function proxyConfig(): ProxyConfig | null {
  const header = (env('TRUST_PROXY_HEADER') ?? '').trim().toLowerCase();
  if (!header) return null;
  const rawHops = Number(env('TRUST_PROXY_HOPS') ?? '1');
  const hops = Number.isInteger(rawHops) && rawHops >= 1 ? rawHops : 1;
  return { header, hops };
}

function pickFromChain(value: string | null, hops: number): string | undefined {
  if (!value) return undefined;
  const parts = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return undefined;
  // Take the entry added by the last trusted proxy, never the client-supplied leftmost value blindly.
  return parts[Math.max(0, parts.length - hops)];
}

/**
 * Resolve the client IP for rate limiting.
 * Only the header configured in TRUST_PROXY_HEADER is trusted; otherwise the
 * connection address (`clientAddress` on Node is the socket remote address)
 * is used.
 */
export function resolveClientIp(
  request: Request,
  socketAddress: string | undefined,
  config: ProxyConfig | null = proxyConfig(),
): string {
  if (config) {
    const raw = request.headers.get(config.header);
    const value = config.header === 'x-forwarded-for' ? pickFromChain(raw, config.hops) : raw?.trim();
    if (value) return value;
  }
  const fallback = socketAddress?.trim();
  return fallback || 'local';
}
