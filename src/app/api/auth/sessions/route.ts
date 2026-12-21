import type { NextRequest } from 'next/server';
import { handleApiError, ok } from '@/lib/api';
import { listUserSessions, requireApiUser } from '@/lib/auth';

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
