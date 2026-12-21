import { describe, expect, it } from 'vitest';
import { getClientIp } from '@/lib/client-ip';

function headers(init: Record<string, string>) {
  return new Headers(init);
}

describe('getClientIp', () => {
  it('prefers the proxy-set X-Real-IP over a client-supplied X-Forwarded-For chain', () => {
    const result = getClientIp(
      headers({
        'x-real-ip': '203.0.113.9',
        'x-forwarded-for': '198.51.100.7, 203.0.113.9',
      }),
    );
    expect(result).toBe('203.0.113.9');
  });

  it('falls back to the first X-Forwarded-For entry when X-Real-IP is absent', () => {
    const result = getClientIp(headers({ 'x-forwarded-for': ' 203.0.113.9 , 10.0.0.1' }));
    expect(result).toBe('203.0.113.9');
  });

  it('accepts IPv6 addresses', () => {
    expect(getClientIp(headers({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
  });

  it('rejects malformed values instead of storing attacker-controlled strings', () => {
    const result = getClientIp(
      headers({
        'x-real-ip': 'not-an-ip',
        'x-forwarded-for': 'evil, 203.0.113.9',
      }),
    );
    expect(result).toBe('unknown');
  });

  it('returns unknown when neither header is present', () => {
    expect(getClientIp(headers({}))).toBe('unknown');
  });
});
