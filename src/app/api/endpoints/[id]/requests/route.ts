import type { NextRequest } from 'next/server';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { capturedRequests, endpoints } from '@/db/schema';
import {
  ApiError,
  handleApiError,
  ok,
  parseIdParam,
  parsePagination,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const endpointId = parseIdParam(rawId);

    const [endpoint] = await db
      .select({ id: endpoints.id })
      .from(endpoints)
      .where(and(eq(endpoints.id, endpointId), eq(endpoints.userId, auth.user.id)))
      .limit(1);
    if (!endpoint) throw new ApiError(404, '端点不存在');

    const searchParams = request.nextUrl.searchParams;
    const { page, pageSize, offset } = parsePagination(searchParams);
    const method = searchParams.get('method')?.trim().toUpperCase();
    const q = searchParams.get('q')?.trim();

    const where = and(
      eq(capturedRequests.endpointId, endpointId),
      method ? eq(capturedRequests.method, method) : undefined,
      q
        ? or(
            ilike(capturedRequests.path, `%${q}%`),
            ilike(capturedRequests.body, `%${q}%`),
          )
        : undefined,
    );

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(capturedRequests)
      .where(where);

    const records = await db
      .select({
        id: capturedRequests.id,
        endpointId: capturedRequests.endpointId,
        method: capturedRequests.method,
        path: capturedRequests.path,
        responseStatus: capturedRequests.responseStatus,
        matchedRuleId: capturedRequests.matchedRuleId,
        bodySize: capturedRequests.bodySize,
        contentType: capturedRequests.contentType,
        sourceIp: capturedRequests.sourceIp,
        receivedAt: capturedRequests.receivedAt,
      })
      .from(capturedRequests)
      .where(where)
      .orderBy(desc(capturedRequests.receivedAt))
      .limit(pageSize)
      .offset(offset);

    return ok({ total: countRow?.total ?? 0, page, pageSize, records });
  } catch (error) {
    return handleApiError(error);
  }
}
