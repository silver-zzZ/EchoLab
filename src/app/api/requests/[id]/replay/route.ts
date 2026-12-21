import type { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { capturedRequests, endpoints, replays } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseIdParam,
  parseJsonBody,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { replaySchema } from '@/lib/validators';
import { safeFetch, SsrfError } from '@/lib/ssrf';
import { auditFromRequest } from '@/lib/audit';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const { id: rawId } = await context.params;
    const requestId = parseIdParam(rawId);

    const [row] = await db
      .select({ request: capturedRequests })
      .from(capturedRequests)
      .innerJoin(endpoints, eq(capturedRequests.endpointId, endpoints.id))
      .where(and(eq(capturedRequests.id, requestId), eq(endpoints.userId, auth.user.id)))
      .limit(1);
    if (!row) throw new ApiError(404, '请求记录不存在');

    const data = await parseJsonBody(request, replaySchema);
    const original = row.request;

    let result;
    try {
      result = await safeFetch(data.targetUrl, {
        method: original.method,
        headers: original.headers,
        body:
          original.method === 'GET' || original.method === 'HEAD'
            ? undefined
            : original.body,
        timeoutMs: 10000,
        maxResponseBytes: 131072,
      });
    } catch (error) {
      if (error instanceof SsrfError) {
        await auditFromRequest(
          request,
          { id: auth.user.id, username: auth.user.username },
          {
            action: 'request.replay',
            resourceType: 'request',
            resourceId: requestId,
            result: 'failure',
            detail: { targetUrl: data.targetUrl, reason: error.message },
          },
        );
        throw new ApiError(400, error.message);
      }
      throw error;
    }

    const [saved] = await db
      .insert(replays)
      .values({
        requestId,
        userId: auth.user.id,
        targetUrl: data.targetUrl,
        responseStatus: result.status,
        durationMs: result.durationMs,
        responseHeaders: result.headers,
        responseBody: result.body,
      })
      .returning({ id: replays.id, createdAt: replays.createdAt });

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'request.replay',
        resourceType: 'request',
        resourceId: requestId,
        detail: { targetUrl: data.targetUrl, status: result.status },
      },
    );

    return ok({
      replayId: saved.id,
      createdAt: saved.createdAt,
      targetUrl: data.targetUrl,
      status: result.status,
      durationMs: result.durationMs,
      headers: result.headers,
      body: result.body,
      bodyTruncated: result.bodyTruncated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
