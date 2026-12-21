import type { NextRequest } from 'next/server';
import { assertSameOrigin, handleApiError, ok } from '@/lib/api';
import { listUserSessions, requireApiUser, revokeAllUserSessions } from '@/lib/auth';
import { auditFromRequest } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiUser(request);
    const sessions = await listUserSessions(auth.user.id, auth.sid);
    return ok(sessions);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    await revokeAllUserSessions(auth.user.id, auth.sid);
    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'auth.session_revoke',
        resourceType: 'session',
        detail: { scope: 'other_sessions' },
      },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
