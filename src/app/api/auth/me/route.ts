import type { NextRequest } from 'next/server';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { endpoints, users } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseJsonBody,
} from '@/lib/api';
import {
  clearSessionCookie,
  requireApiUser,
  revokeAllUserSessions,
} from '@/lib/auth';
import { verifyPassword } from '@/lib/password';
import { selfAccountDeleteSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiUser(request);
    return ok(auth.user);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiUser(request);
    const data = await parseJsonBody(request, selfAccountDeleteSchema);

    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, auth.user.id), isNull(users.deletedAt)))
      .limit(1);
    if (!row || !(await verifyPassword(row.passwordHash, data.password))) {
      await auditFromRequest(
        request,
        { id: auth.user.id, username: auth.user.username },
        {
          action: 'auth.account_delete',
          resourceType: 'user',
          resourceId: auth.user.id,
          result: 'failure',
          detail: { reason: 'invalid_password' },
        },
      );
      throw new ApiError(400, '当前登录密码校验不正确');
    }

    if (row.role === 'admin') {
      const [otherAdmins] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(users)
        .where(
          and(
            eq(users.role, 'admin'),
            eq(users.status, 'active'),
            isNull(users.deletedAt),
            ne(users.id, row.id),
          ),
        );
      if ((otherAdmins?.total ?? 0) === 0) {
        throw new ApiError(400, '系统至少需要保留一名可用管理员，无法注销唯一管理员账号');
      }
    }

    const now = new Date();
    const archivedUsername = `${row.username.slice(0, 42)}__del_${now.getTime().toString(36)}`;
    await db
      .update(users)
      .set({
        username: archivedUsername,
        deletedAt: now,
        status: 'disabled',
        updatedAt: now,
      })
      .where(eq(users.id, row.id));

    await revokeAllUserSessions(row.id);
    await db
      .update(endpoints)
      .set({ isActive: false, updatedAt: now })
      .where(eq(endpoints.userId, row.id));

    await auditFromRequest(
      request,
      { id: row.id, username: row.username },
      {
        action: 'auth.account_delete',
        resourceType: 'user',
        resourceId: row.id,
        detail: { username: row.username },
      },
    );

    const response = ok(null);
    clearSessionCookie(response, request);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
