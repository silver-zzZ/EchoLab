import type { NextRequest } from 'next/server';
import { and, desc, eq, ilike, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '@/lib/db';
import { capturedRequests, endpoints } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseJsonBody,
  parsePagination,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { endpointCreateSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiUser(request);
    const { page, pageSize, offset } = parsePagination(request.nextUrl.searchParams);
    const keyword = request.nextUrl.searchParams.get('keyword')?.trim();

    const where = and(
      eq(endpoints.userId, auth.user.id),
      keyword ? ilike(endpoints.name, `%${keyword}%`) : undefined,
    );

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(endpoints)
      .where(where);

    const rows = await db
      .select({
        id: endpoints.id,
        name: endpoints.name,
        description: endpoints.description,
        token: endpoints.token,
        isActive: endpoints.isActive,
        expiresAt: endpoints.expiresAt,
        createdAt: endpoints.createdAt,
        updatedAt: endpoints.updatedAt,
        requestCount: sql<number>`(select count(*)::int from "captured_requests" cr where cr.endpoint_id = "endpoints"."id")`,
      })
      .from(endpoints)
      .where(where)
      .orderBy(desc(endpoints.createdAt))
      .limit(pageSize)
      .offset(offset);

    return ok({
      total: countRow?.total ?? 0,
      page,
      pageSize,
      records: rows.map((row) => ({ ...row, hookPath: `/hook/${row.token}` })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const data = await parseJsonBody(request, endpointCreateSchema);
    if (data.expiresAt && data.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, '过期时间必须晚于当前时间');
    }

    const token = nanoid(16);
    const [created] = await db
      .insert(endpoints)
      .values({
        userId: auth.user.id,
        name: data.name,
        description: data.description,
        token,
        expiresAt: data.expiresAt ?? null,
      })
      .returning();

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      { action: 'endpoint.create', resourceType: 'endpoint', resourceId: created.id, detail: { name: created.name } },
    );

    return ok({ ...created, hookPath: `/hook/${created.token}` }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
