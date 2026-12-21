import type { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/db/schema';
import {
  assertSameOrigin,
  handleApiError,
  ok,
  parseJsonBody,
} from '@/lib/api';
import { requireApiUser } from '@/lib/auth';
import { profileUpdateSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const data = await parseJsonBody(request, profileUpdateSchema);

    const [updated] = await db
      .update(users)
      .set({
        nickname: data.nickname,
        email: data.email ?? null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, auth.user.id))
      .returning({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        email: users.email,
        role: users.role,
      });

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      { action: 'auth.profile_update', resourceType: 'user', resourceId: auth.user.id },
    );
    return ok(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
