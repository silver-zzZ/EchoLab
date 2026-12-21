import type { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { capturedRequests, endpoints } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseIdParam,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { auditFromRequest } from '@/lib/audit';

export const dynamic = 'force-dynamic';

async function findOwnedRequest(requestId: string, userId: string) {
  const [row] = await db
    .select({ request: capturedRequests, endpointName: endpoints.name, endpointToken: endpoints.token })
    .from(capturedRequests)
    .innerJoin(endpoints, eq(capturedRequests.endpointId, endpoints.id))
    .where(and(eq(capturedRequests.id, requestId), eq(endpoints.userId, userId)))
    .limit(1);
  if (!row) throw new ApiError(404, '请求记录不存在');
  return row;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const id = parseIdParam(rawId);
    const row = await findOwnedRequest(id, auth.user.id);
    return ok({
      ...row.request,
      endpointName: row.endpointName,
      endpointToken: row.endpointToken,
    });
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
    await findOwnedRequest(id, auth.user.id);
    await db.delete(capturedRequests).where(eq(capturedRequests.id, id));

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      { action: 'request.delete', resourceType: 'request', resourceId: id },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
