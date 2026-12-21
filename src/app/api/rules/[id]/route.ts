import type { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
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
import { ruleUpdateSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

async function findOwnedRule(ruleId: string, userId: string) {
  const [row] = await db
    .select({ rule: mockRules, endpointId: endpoints.id })
    .from(mockRules)
    .innerJoin(endpoints, eq(mockRules.endpointId, endpoints.id))
    .where(and(eq(mockRules.id, ruleId), eq(endpoints.userId, userId)))
    .limit(1);
  if (!row) throw new ApiError(404, '规则不存在');
  return row;
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const ruleId = parseIdParam(rawId);
    const existing = await findOwnedRule(ruleId, auth.user.id);
    const data = await parseJsonBody(request, ruleUpdateSchema);

    const updates: Partial<typeof mockRules.$inferInsert> = { updatedAt: new Date() };
    if (data.name !== undefined) updates.name = data.name;
    if (data.priority !== undefined) updates.priority = data.priority;
    if (data.enabled !== undefined) updates.enabled = data.enabled;
    if (data.match !== undefined) updates.match = data.match;
    if (data.response !== undefined) {
      updates.responseStatus = data.response.status;
      updates.responseHeaders = data.response.headers;
      updates.responseBody = data.response.body;
      updates.delayMs = data.response.delayMs;
    }

    const [updated] = await db
      .update(mockRules)
      .set(updates)
      .where(eq(mockRules.id, ruleId))
      .returning();

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'rule.update',
        resourceType: 'rule',
        resourceId: ruleId,
        detail: { endpointId: existing.endpointId },
      },
    );
    return ok(updated);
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
    const ruleId = parseIdParam(rawId);
    const existing = await findOwnedRule(ruleId, auth.user.id);
    await db.delete(mockRules).where(eq(mockRules.id, ruleId));

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'rule.delete',
        resourceType: 'rule',
        resourceId: ruleId,
        detail: { endpointId: existing.endpointId },
      },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
