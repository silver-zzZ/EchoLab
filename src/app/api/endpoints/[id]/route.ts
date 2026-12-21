import type { NextRequest } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { capturedRequests, endpoints, mockRules } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseIdParam,
  parseJsonBody,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { endpointUpdateSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export const dynamic = 'force-dynamic';

async function findOwnedEndpoint(id: string, userId: string) {
  const [endpoint] = await db
    .select()
    .from(endpoints)
    .where(and(eq(endpoints.id, id), eq(endpoints.userId, userId)))
    .limit(1);
  if (!endpoint) throw new ApiError(404, '端点不存在');
  return endpoint;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const id = parseIdParam(rawId);
    const endpoint = await findOwnedEndpoint(id, auth.user.id);

    const [counts] = await db
      .select({
        requestCount: sql<number>`(select count(*)::int from ${capturedRequests} cr where cr.endpoint_id = ${endpoint.id})`,
        ruleCount: sql<number>`(select count(*)::int from ${mockRules} mr where mr.endpoint_id = ${endpoint.id})`,
      })
      .from(endpoints)
      .where(eq(endpoints.id, endpoint.id));

    return ok({
      ...endpoint,
      hookPath: `/hook/${endpoint.token}`,
      requestCount: counts?.requestCount ?? 0,
      ruleCount: counts?.ruleCount ?? 0,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const id = parseIdParam(rawId);
    await findOwnedEndpoint(id, auth.user.id);
    const data = await parseJsonBody(request, endpointUpdateSchema);

    if (data.expiresAt instanceof Date && data.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, '过期时间必须晚于当前时间');
    }

    const updates: Partial<typeof endpoints.$inferInsert> = { updatedAt: new Date() };
    if (data.name !== undefined) updates.name = data.name;
    if (data.description !== undefined) updates.description = data.description;
    if (data.isActive !== undefined) updates.isActive = data.isActive;
    if (data.expiresAt !== undefined) updates.expiresAt = data.expiresAt;

    const [updated] = await db
      .update(endpoints)
      .set(updates)
      .where(eq(endpoints.id, id))
      .returning();

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'endpoint.update',
        resourceType: 'endpoint',
        resourceId: id,
        detail: { fields: Object.keys(data) },
      },
    );
    return ok({ ...updated, hookPath: `/hook/${updated.token}` });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const id = parseIdParam(rawId);
    const endpoint = await findOwnedEndpoint(id, auth.user.id);
    await db.delete(endpoints).where(eq(endpoints.id, id));

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      { action: 'endpoint.delete', resourceType: 'endpoint', resourceId: id, detail: { name: endpoint.name } },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
