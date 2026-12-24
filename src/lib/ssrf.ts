import dnsCallback from 'node:dns';
import { promises as dnsPromises } from 'node:dns';
import ipaddr from 'ipaddr.js';
import { Agent, fetch as undiciFetch } from 'undici';
import { env } from './env';

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfError';
  }
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

export function isBlockedIp(ip: string): boolean {
  const cleaned = ip.trim().replace(/^\[|\]$/g, '').split('%')[0];
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    addr = ipaddr.parse(cleaned);
  } catch {
    return true;
  }
  if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) {
    addr = (addr as ipaddr.IPv6).toIPv4Address();
  }
  // Only globally routable unicast addresses are allowed.
  return addr.range() !== 'unicast';
}

function isAllowListedHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return env.ssrfAllowHosts.includes(normalized);
}

/**
 * Syntax-level validation. DNS names are additionally checked at connect time
 * by safeLookup so that DNS rebinding cannot bypass the policy.
 */
export function validateOutboundUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new SsrfError('目标 URL 格式不合法');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SsrfError('仅允许 http/https 协议');
  }
  if (url.username || url.password) {
    throw new SsrfError('目标 URL 不允许携带用户名密码');
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) throw new SsrfError('目标 URL 缺少主机名');

  if (isAllowListedHost(hostname)) return url;

  if (
    hostname === 'localhost' ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new SsrfError('该目标地址不允许访问');
  }

  const ipVersion = ipaddr.IPv4.isValid(hostname)
    ? 4
    : ipaddr.IPv6.isValid(hostname)
      ? 6
      : 0;
  if (ipVersion > 0 && isBlockedIp(hostname)) {
    throw new SsrfError('该目标地址不属于允许访问的范围');
  }
  return url;
}

type LookupAddress = { address: string; family: number };
type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address?: string | LookupAddress[],
  family?: number,
) => void;

function buildSafeLookup(hostname: string, allowListed: boolean) {
  return (
    lookupHostname: string,
    options: dnsCallback.LookupOptions | number | undefined,
    callback: LookupCallback,
  ) => {
    dnsCallback.lookup(
      lookupHostname,
      { all: true, verbatim: true },
      (err: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => {
        if (err) return callback(err);
        const candidates = addresses.filter((a) =>
          allowListed ? true : !isBlockedIp(a.address),
        );
        if (candidates.length === 0) {
          return callback(
            Object.assign(new Error('该目标地址不允许访问'), { code: 'ESSRFBLOCKED' }),
          );
        }
        const opts = typeof options === 'object' && options ? options : {};
        const wantedFamily = typeof opts.family === 'number' && opts.family !== 0 ? opts.family : undefined;
        const filtered = wantedFamily
          ? candidates.filter((a) => a.family === wantedFamily)
          : candidates;
        if (filtered.length === 0) {
          return callback(
            Object.assign(new Error('该目标地址不允许访问'), { code: 'ESSRFBLOCKED' }),
          );
        }
        if (opts.all) {
          return callback(null, filtered);
        }
        return callback(null, filtered[0].address, filtered[0].family);
      },
    );
  };
}

export async function resolveAndValidateHost(hostname: string): Promise<boolean> {
  const cleaned = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isAllowListedHost(cleaned)) return true;
  if (ipaddr.IPv4.isValid(cleaned) || ipaddr.IPv6.isValid(cleaned)) {
    return !isBlockedIp(cleaned);
  }
  const addresses = await dnsPromises.lookup(cleaned, { all: true, verbatim: true });
  return addresses.length > 0 && addresses.every((a) => !isBlockedIp(a.address));
}

const HOP_BY_HOP_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'accept-encoding',
  'cookie',
  'authorization',
]);

export type SafeFetchOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  timeoutMs?: number;
  maxResponseBytes?: number;
};

export type SafeFetchResult = {
  status: number;
  headers: Record<string, string>;
  body: string;
  bodyTruncated: boolean;
  durationMs: number;
  finalUrl: string;
};

export async function safeFetch(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const url = validateOutboundUrl(rawUrl);
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const allowListed = isAllowListedHost(hostname);

  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(options.headers ?? {})) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower)) continue;
    if (lower.startsWith('proxy-') || lower.startsWith('sec-')) continue;
    headers[key] = value;
  }
  headers['accept-encoding'] = 'identity';
  headers['user-agent'] = 'EchoLab-Replay/1.0';

  const agent = new Agent({
    connect: {
      timeout: 5000,
      lookup: buildSafeLookup(hostname, allowListed) as never,
    },
  });

  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 10000, 1000), 30000);
  const maxBytes = Math.min(Math.max(options.maxResponseBytes ?? 131072, 1024), 1048576);
  const start = Date.now();

  try {
    const response = await undiciFetch(url, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : options.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      dispatcher: agent,
      duplex: options.body ? 'half' : undefined,
    });

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    let body = '';
    let bodyTruncated = false;
    if (response.body) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          const allowed = value.byteLength - (total - maxBytes);
          if (allowed > 0) chunks.push(value.subarray(0, allowed));
          bodyTruncated = true;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
      const merged = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      body = new TextDecoder().decode(merged);
    }

    return {
      status: response.status,
      headers: responseHeaders,
      body,
      bodyTruncated,
      durationMs: Date.now() - start,
      finalUrl: url.toString(),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const cause = (error as { cause?: { code?: string; message?: string } })?.cause;
    if (message.includes('ESSRFBLOCKED') || cause?.code === 'ESSRFBLOCKED') {
      throw new SsrfError('该目标地址不允许访问');
    }
    throw new SsrfError(`重放请求失败：${cause?.message ?? message}`);
  } finally {
    await agent.close().catch(() => {});
  }
}
