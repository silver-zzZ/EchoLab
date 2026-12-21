import type { NextRequest } from 'next/server';
import { db } from './db';
import { auditLogs } from '@/db/schema';
import { getRequestMeta } from './api';
import { logger } from './logger';

export type AuditInput = {
  userId?: string | null;
  username?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  method?: string | null;
  path?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  result?: 'success' | 'failure';
  detail?: Record<string, unknown> | null;
};

function truncate(value: string | null | undefined, max: number): string | null {
  if (!value) return value ?? null;
  return value.length > max ? value.slice(0, max) : value;
}

export async function writeAudit(input: AuditInput): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      userId: input.userId ?? null,
      username: truncate(input.username ?? null, 64),
      action: input.action,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ? String(input.resourceId).slice(0, 64) : null,
      method: input.method ?? null,
      path: truncate(input.path ?? null, 512),
      ip: truncate(input.ip ?? null, 64),
      userAgent: truncate(input.userAgent ?? null, 512),
      result: input.result ?? 'success',
      detail: input.detail ?? null,
    });
  } catch (error) {
    logger.warn({ err: error instanceof Error ? error.message : String(error) }, 'failed to write audit log');
  }
}

export async function auditFromRequest(
  request: NextRequest,
  actor: { id?: string | null; username?: string | null } | null,
  input: Omit<AuditInput, 'userId' | 'username' | 'method' | 'path' | 'ip' | 'userAgent'>,
): Promise<void> {
  const meta = getRequestMeta(request);
  await writeAudit({
    userId: actor?.id ?? null,
    username: actor?.username ?? null,
    method: request.method,
    path: request.nextUrl.pathname,
    ip: meta.ip,
    userAgent: meta.userAgent,
    ...input,
  });
}
