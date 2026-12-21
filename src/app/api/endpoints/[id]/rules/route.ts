import type { NextRequest } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { endpoints, mockRules } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseIdParam,
  parseJsonBody,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { ruleCreateSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export const dynamic = 'force-dynamic';

async function assertOwnedEndpoint(id: string, userId: string) {
  const [endpoint] = await db
    .select({ id: endpoints.id })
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
    const endpointId = parseIdParam(rawId);
    await assertOwnedEndpoint(endpointId, auth.user.id);

    const rules = await db
      .select()
      .from(mockRules)
      .where(eq(mockRules.endpointId, endpointId))
      .orderBy(asc(mockRules.priority), asc(mockRules.createdAt));

    return ok(rules);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const endpointId = parseIdParam(rawId);
    await assertOwnedEndpoint(endpointId, auth.user.id);

    const data = await parseJsonBody(request, ruleCreateSchema);
    const [created] = await db
      .insert(mockRules)
      .values({
        endpointId,
        name: data.name,
        priority: data.priority,
        enabled: data.enabled,
        match: data.match,
        responseStatus: data.response.status,
        responseHeaders: data.response.headers,
        responseBody: data.response.body,
        delayMs: data.response.delayMs,
      })
      .returning();

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'rule.create',
        resourceType: 'rule',
        resourceId: created.id,
        detail: { endpointId, name: created.name },
      },
    );
    return ok(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
