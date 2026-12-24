import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const proxyConfig = readFileSync(
  new URL('../deploy/nginx/snippets/echolab-proxy.conf', import.meta.url),
  'utf8',
);

describe('nginx client address forwarding', () => {
  it('overwrites X-Forwarded-For with the connection peer', () => {
    expect(proxyConfig).toMatch(/proxy_set_header\s+X-Forwarded-For\s+\$remote_addr\s*;/);
    expect(proxyConfig).not.toContain('$proxy_add_x_forwarded_for');
  });

  it('overwrites X-Real-IP with the connection peer', () => {
    expect(proxyConfig).toMatch(/proxy_set_header\s+X-Real-IP\s+\$remote_addr\s*;/);
  });
});
