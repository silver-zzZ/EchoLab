import { describe, expect, it } from 'vitest';
import { isBlockedIp, SsrfError, validateOutboundUrl } from '@/lib/ssrf';

describe('isBlockedIp', () => {
  it('blocks loopback, private, link-local and reserved IPv4 ranges', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it('blocks IPv6 loopback, ULA, link-local and IPv4-mapped private addresses', () => {
    for (const ip of ['::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1']) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it('allows public unicast addresses', () => {
    for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });
});

describe('validateOutboundUrl', () => {
  it('accepts public http/https URLs', () => {
    expect(validateOutboundUrl('https://example.com/webhook').hostname).toBe('example.com');
    expect(validateOutboundUrl('http://93.184.216.34/x').hostname).toBe('93.184.216.34');
  });

  it('rejects non-http protocols and credentials', () => {
    expect(() => validateOutboundUrl('file:///etc/passwd')).toThrow(SsrfError);
    expect(() => validateOutboundUrl('ftp://example.com/a')).toThrow(SsrfError);
    expect(() => validateOutboundUrl('https://user:pass@example.com/')).toThrow(SsrfError);
  });

  it('rejects localhost, internal suffixes and private IP literals', () => {
    for (const url of [
      'http://localhost:3000/',
      'http://foo.localhost/',
      'http://service.internal/',
      'http://printer.local/',
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]:3000/',
      'http://10.0.0.5/',
      'http://2130706433/',
    ]) {
      expect(() => validateOutboundUrl(url), url).toThrow(SsrfError);
    }
  });
});
