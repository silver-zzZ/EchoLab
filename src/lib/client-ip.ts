import { isIP } from 'node:net';

type HeadersLike = { get(name: string): string | null };

/**
 * Resolve the client IP from headers set by the trusted reverse proxy.
 *
 * The edge Nginx overwrites both X-Real-IP and X-Forwarded-For with
 * `$remote_addr` (see deploy/nginx/snippets/echolab-proxy.conf), so a client
 * cannot choose the value by sending its own headers. X-Real-IP is preferred;
 * the first X-Forwarded-For entry is only a fallback for deployments that do
 * not set X-Real-IP. Only syntactically valid IPs are accepted so that garbage
 * input cannot pollute rate-limit keys or audit records.
 */
export function getClientIp(headers: HeadersLike): string {
  const candidates = [
    headers.get('x-real-ip')?.trim(),
    headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  ];
  for (const candidate of candidates) {
    if (candidate && isIP(candidate) !== 0) {
      return candidate.slice(0, 64);
    }
  }
  return 'unknown';
}
