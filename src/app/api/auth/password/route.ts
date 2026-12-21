import type { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseJsonBody,
} from '@/lib/api';
import { requireApiUser, revokeAllUserSessions } from '@/lib/auth';
import { hashPassword, verifyPassword } from '@/lib/password';
import { passwordChangeSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const data = await parseJsonBody(request, passwordChangeSchema);

    const [row] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, auth.user.id))
      .limit(1);
    if (!row || !(await verifyPassword(row.passwordHash, data.oldPassword))) {
      await auditFromRequest(
        request,
        { id: auth.user.id, username: auth.user.username },
        {
          action: 'auth.password_change',
          resourceType: 'user',
          resourceId: auth.user.id,
          result: 'failure',
          detail: { reason: 'invalid_old_password' },
        },
      );
      throw new ApiError(400, '当前密码不正确');
    }

    const passwordHash = await hashPassword(data.newPassword);
    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, auth.user.id));

    await revokeAllUserSessions(auth.user.id, auth.sid);

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      { action: 'auth.password_change', resourceType: 'user', resourceId: auth.user.id },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
