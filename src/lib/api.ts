import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { logger } from './logger';

export class ApiError extends Error {
  status: number;
  code: number;
  details?: unknown;

  constructor(status: number, message: string, code?: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code ?? status;
    this.details = details;
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ code: 0, message: 'ok', data }, init);
}

export function fail(status: number, message: string, code?: number, details?: unknown) {
  return NextResponse.json(
    { code: code ?? status, message, data: null, ...(details ? { details } : {}) },
    { status },
  );
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return fail(error.status, error.message, error.code, error.details);
  }
  logger.error({ err: error instanceof Error ? error.stack ?? error.message : String(error) }, 'unhandled api error');
  return fail(500, '服务器内部错误');
}

export async function parseJsonBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, '请求体不是合法的 JSON');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new ApiError(400, '参数校验失败', 400, details);
  }
  return result.data;
}

export type RequestMeta = { ip: string; userAgent: string };

export function getRequestMeta(request: NextRequest): RequestMeta {
  const realIp = request.headers.get('x-real-ip')?.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  const ip =
    realIp ||
    forwarded?.split(',')[0]?.trim() ||
    'unknown';
  const userAgent = (request.headers.get('user-agent') ?? 'unknown').slice(0, 512);
  return { ip: ip.slice(0, 64), userAgent };
}

/** Basic CSRF defence for browser requests: reject if Origin is present and differs from Host. */
export function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  let originHost: string | null = null;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = null;
  }
  if (!originHost || !host || originHost !== host) {
    throw new ApiError(403, '跨站请求被拒绝');
  }
}

export function parsePagination(searchParams: URLSearchParams, maxPageSize = 100) {
  const pageRaw = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const pageSizeRaw = Number.parseInt(searchParams.get('pageSize') ?? '20', 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const pageSize =
    Number.isFinite(pageSizeRaw) && pageSizeRaw > 0
      ? Math.min(pageSizeRaw, maxPageSize)
      : 20;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function parseIdParam(id: string): string {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(id)) {
    throw new ApiError(404, '资源不存在');
  }
  return id;
}
