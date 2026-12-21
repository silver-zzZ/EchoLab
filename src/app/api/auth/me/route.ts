import type { NextRequest } from 'next/server';
import { handleApiError, ok } from '@/lib/api';
import { requireApiUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiUser(request);
    return ok(auth.user);
  } catch (error) {
    return handleApiError(error);
  }
}
