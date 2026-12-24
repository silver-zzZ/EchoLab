import type { NextRequest } from 'next/server';
import { assertSameOrigin, handleApiError, ok } from '@/lib/api';
import {
  clearSessionCookie,
  destroySession,
  getAuthFromRequest,
} from '@/lib/auth';
import { auditFromRequest } from '@/lib/audit';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await getAuthFromRequest(request);
    if (auth) {
      await destroySession(auth.sid, auth.user.id);
    }
    const response = ok(null);
    clearSessionCookie(response, request);
    if (auth) {
      await auditFromRequest(
        request,
        { id: auth.user.id, username: auth.user.username },
        { action: 'auth.logout', resourceType: 'user', resourceId: auth.user.id },
      );
    }
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
