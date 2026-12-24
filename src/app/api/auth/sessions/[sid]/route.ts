import type { NextRequest } from 'next/server';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
} from '@/lib/api';
import {
  clearSessionCookie,
  destroySession,
  getSessionOwner,
  requireApiUser,
} from '@/lib/auth';
import { sessionSidSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ sid: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const { sid } = await context.params;
    const parsed = sessionSidSchema.safeParse(sid);
    if (!parsed.success) throw new ApiError(404, '会话不存在');

    const owner = await getSessionOwner(sid);
    if (!owner || owner !== auth.user.id) {
      throw new ApiError(404, '会话不存在');
    }

    await destroySession(sid, auth.user.id);
    const response = ok(null);
    if (sid === auth.sid) clearSessionCookie(response, request);

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'auth.session_revoke',
        resourceType: 'session',
        resourceId: sid.slice(0, 8),
        detail: { current: sid === auth.sid },
      },
    );
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
