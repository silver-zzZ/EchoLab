import type { NextRequest } from 'next/server';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { endpoints, users } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseJsonBody,
  parsePagination,
} from '@/lib/api';
import { requireApiAdmin } from '@/lib/auth';
import { hashPassword } from '@/lib/password';
import { adminUserCreateSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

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
        endpointCount: sql<number>`(select count(*)::int from "endpoints" e where e.user_id = "users"."id")`,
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

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiAdmin(request);
    const data = await parseJsonBody(request, adminUserCreateSchema);

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, data.username))
      .limit(1);
    if (existing.length > 0) {
      throw new ApiError(409, '该用户名已被占用');
    }

    const passwordHash = await hashPassword(data.password);
    let created: {
      id: string;
      username: string;
      nickname: string;
      email: string | null;
      role: string;
      status: string;
      createdAt: Date;
    };
    try {
      const [row] = await db
        .insert(users)
        .values({
          username: data.username,
          passwordHash,
          nickname: data.nickname ?? data.username,
          email: data.email ?? null,
          role: data.role,
          status: 'active',
        })
        .returning({
          id: users.id,
          username: users.username,
          nickname: users.nickname,
          email: users.email,
          role: users.role,
          status: users.status,
          createdAt: users.createdAt,
        });
      created = row;
    } catch (err) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        throw new ApiError(409, '该用户名已被占用');
      }
      throw err;
    }

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'admin.user_create',
        resourceType: 'user',
        resourceId: created.id,
        detail: { username: created.username, role: created.role },
      },
    );

    return ok(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
