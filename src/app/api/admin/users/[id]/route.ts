import type { NextRequest } from 'next/server';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { endpoints, users } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  handleApiError,
  ok,
  parseIdParam,
} from '@/lib/api';
import { requireApiAdmin, revokeAllUserSessions } from '@/lib/auth';
import { auditFromRequest } from '@/lib/audit';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiAdmin(request);
    const { id: rawId } = await context.params;
    const targetId = parseIdParam(rawId);

    if (targetId === auth.user.id) {
      throw new ApiError(400, '不能删除自己的账号');
    }

    const [target] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, targetId), isNull(users.deletedAt)))
      .limit(1);
    if (!target) throw new ApiError(404, '用户不存在');

    if (target.role === 'admin') {
      const [otherAdmins] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(users)
        .where(
          and(
            eq(users.role, 'admin'),
            eq(users.status, 'active'),
            isNull(users.deletedAt),
            ne(users.id, targetId),
          ),
        );
      if ((otherAdmins?.total ?? 0) === 0) {
        throw new ApiError(400, '至少需要保留一名可用管理员');
      }
    }

    const now = new Date();
    await db
      .update(users)
      .set({ deletedAt: now, status: 'disabled', updatedAt: now })
      .where(eq(users.id, targetId));
    await revokeAllUserSessions(targetId);
    await db
      .update(endpoints)
      .set({ isActive: false, updatedAt: now })
      .where(eq(endpoints.userId, targetId));

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'admin.user_delete',
        resourceType: 'user',
        resourceId: targetId,
        detail: { username: target.username },
      },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
