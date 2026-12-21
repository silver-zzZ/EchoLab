import type { NextRequest } from 'next/server';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { endpoints, users } from '@/db/schema';
import { handleApiError, ok, parsePagination } from '@/lib/api';
import { requireApiAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireApiAdmin(request);
    const searchParams = request.nextUrl.searchParams;
    const { page, pageSize, offset } = parsePagination(searchParams, 50);
    const keyword = searchParams.get('keyword')?.trim();
    const status = searchParams.get('status')?.trim();

    const where = and(
      isNull(users.deletedAt),
      keyword
        ? or(ilike(users.username, `%${keyword}%`), ilike(users.nickname, `%${keyword}%`))
        : undefined,
      status === 'active' || status === 'disabled' ? eq(users.status, status) : undefined,
    );

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(users)
      .where(where);

    const records = await db
      .select({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        email: users.email,
        role: users.role,
        status: users.status,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        endpointCount: sql<number>`(select count(*)::int from ${endpoints} e where e.user_id = ${users.id})`,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(pageSize)
      .offset(offset);

    return ok({ total: countRow?.total ?? 0, page, pageSize, records });
  } catch (error) {
    return handleApiError(error);
  }
}
