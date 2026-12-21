import type { NextRequest } from 'next/server';
import { and, desc, eq, gte, ilike, lte, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLogs } from '@/db/schema';
import {
  ApiError,
  handleApiError,
  ok,
  parsePagination,
} from '@/lib/api';
import { requireApiAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function parseDateParam(value: string | null, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, '时间参数格式不正确');
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
}

export async function GET(request: NextRequest) {
  try {
    await requireApiAdmin(request);
    const searchParams = request.nextUrl.searchParams;
    const { page, pageSize, offset } = parsePagination(searchParams);
    const username = searchParams.get('username')?.trim();
    const action = searchParams.get('action')?.trim();
    const startTime = parseDateParam(searchParams.get('startTime'));
    const endTime = parseDateParam(searchParams.get('endTime'), true);

    const where = and(
      username ? ilike(auditLogs.username, `%${username}%`) : undefined,
      action ? eq(auditLogs.action, action) : undefined,
      startTime ? gte(auditLogs.createdAt, startTime) : undefined,
      endTime ? lte(auditLogs.createdAt, endTime) : undefined,
    );

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(where);

    const records = await db
      .select()
      .from(auditLogs)
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(pageSize)
      .offset(offset);

    return ok({ total: countRow?.total ?? 0, page, pageSize, records });
  } catch (error) {
    return handleApiError(error);
  }
}
