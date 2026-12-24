import type { NextRequest } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db';
import { capturedRequests, endpoints, mockRules } from '@/db/schema';
import { redis } from './redis';
import { env } from './env';
import { logger } from './logger';
import { selectRule, type MatchInput, type MatchableRule } from './hook-match';
import { checkRateLimit } from './rate-limit';
import { ApiError, getRequestMeta } from './api';

const RESPONSE_BLOCKED_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'set-cookie',
]);

async function readBodyWithLimit(
  request: NextRequest,
  maxBytes: number,
): Promise<{ body: string; size: number }> {
  const contentLength = Number.parseInt(request.headers.get('content-length') ?? '', 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new ApiError(413, `请求体超过限制（最大 ${maxBytes} 字节）`);
  }
  if (!request.body) return { body: '', size: 0 };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ApiError(413, `请求体超过限制（最大 ${maxBytes} 字节）`);
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { body: new TextDecoder().decode(merged), size: total };
}

function queryToRecord(searchParams: URLSearchParams): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  searchParams.forEach((value, key) => {
    const existing = out[key];
    if (existing === undefined) out[key] = value;
    else if (Array.isArray(existing)) existing.push(value);
    else out[key] = [existing, value];
  });
  return out;
}

function jsonResponse(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export async function handleHookRequest(
  request: NextRequest,
  token: string,
): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) {
    return jsonResponse({ error: 'endpoint not found' }, 404);
  }

  const [endpoint] = await db
    .select()
    .from(endpoints)
    .where(and(eq(endpoints.token, token), eq(endpoints.isActive, true)))
    .limit(1);

  if (!endpoint || (endpoint.expiresAt && endpoint.expiresAt.getTime() <= Date.now())) {
    return jsonResponse({ error: 'endpoint not found or expired' }, 404);
  }

  const meta = getRequestMeta(request);
  const limit = await checkRateLimit(
    `hook:${token}:${meta.ip}`,
    env.hookRateLimitPerMinute,
    60,
  );
  if (!limit.allowed) {
    return jsonResponse({ error: 'too many requests' }, 429);
  }

  let bodyInfo: { body: string; size: number };
  try {
    bodyInfo = await readBodyWithLimit(request, env.captureMaxBodyBytes);
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse({ error: error.message }, error.status);
    }
    throw error;
  }

  const rawHeaders: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    const sanitized =
      key.toLowerCase() === 'cookie'
        ? value.replace(/echolab_session=[^;\s]+/gi, 'echolab_session=[REDACTED]')
        : value;
    rawHeaders[key] = sanitized.slice(0, 4096);
  });

  const input: MatchInput = {
    method: request.method.toUpperCase(),
    path: request.nextUrl.pathname,
    query: queryToRecord(request.nextUrl.searchParams),
    headers: rawHeaders,
    body: bodyInfo.body,
  };

  const rules = await db
    .select()
    .from(mockRules)
    .where(and(eq(mockRules.endpointId, endpoint.id), eq(mockRules.enabled, true)))
    .orderBy(asc(mockRules.priority), asc(mockRules.createdAt));

  const matched = selectRule(rules as MatchableRule[], input);

  let responseStatus = 200;
  let responseHeaders: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
  };
  let responseBody: string | null = '';
  let delayMs = 0;

  if (matched) {
    const rule = rules.find((item) => item.id === matched.id)!;
    responseStatus = rule.responseStatus;
    delayMs = rule.delayMs;
    responseHeaders = {};
    for (const [key, value] of Object.entries(rule.responseHeaders ?? {})) {
      if (RESPONSE_BLOCKED_HEADERS.has(key.toLowerCase())) continue;
      responseHeaders[key] = value;
    }
    if (!Object.keys(responseHeaders).some((key) => key.toLowerCase() === 'content-type')) {
      responseHeaders['content-type'] = 'text/plain; charset=utf-8';
    }
    responseBody = rule.responseBody ?? '';
  }

  const [inserted] = await db
    .insert(capturedRequests)
    .values({
      endpointId: endpoint.id,
      method: input.method,
      path: input.path,
      query: input.query,
      headers: rawHeaders,
      body: bodyInfo.body,
      bodySize: bodyInfo.size,
      contentType: request.headers.get('content-type') ?? null,
      sourceIp: meta.ip,
      matchedRuleId: matched ? matched.id : null,
      responseStatus,
      receivedAt: new Date(),
    })
    .returning({ id: capturedRequests.id, receivedAt: capturedRequests.receivedAt });

  if (!matched) {
    responseBody = JSON.stringify({ received: true, requestId: inserted.id });
  }

  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, 5000)));
  }

  try {
    await redis.publish(
      `hook:new:${endpoint.id}`,
      JSON.stringify({
        id: inserted.id,
        endpointId: endpoint.id,
        method: input.method,
        path: input.path,
        responseStatus,
        matchedRuleId: matched?.id ?? null,
        sourceIp: meta.ip,
        bodySize: bodyInfo.size,
        receivedAt: inserted.receivedAt.toISOString(),
      }),
    );
  } catch (error) {
    logger.warn({ err: error instanceof Error ? error.message : String(error) }, 'failed to publish hook event');
  }

  const bodyAllowed =
    responseStatus !== 204 && responseStatus !== 205 && responseStatus !== 304;
  const finalBody = bodyAllowed ? responseBody : null;
  if (bodyAllowed && finalBody !== null) {
    responseHeaders['content-length'] = String(new TextEncoder().encode(finalBody).byteLength);
  }
  return new Response(finalBody, { status: responseStatus, headers: responseHeaders });
}
