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
  parseJsonBody,
} from '@/lib/api';
import { requireApiAdmin, revokeAllUserSessions } from '@/lib/auth';
import { adminUserStatusSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const auth = await requireApiAdmin(request);
    const { id: rawId } = await context.params;
    const targetId = parseIdParam(rawId);
    const data = await parseJsonBody(request, adminUserStatusSchema);

    if (targetId === auth.user.id) {
      throw new ApiError(400, '不能修改自己的账号状态');
    }

    const [target] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, targetId), isNull(users.deletedAt)))
      .limit(1);
    if (!target) throw new ApiError(404, '用户不存在');

    if (target.role === 'admin' && data.status === 'disabled') {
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

    await db
      .update(users)
      .set({ status: data.status, updatedAt: new Date() })
      .where(eq(users.id, targetId));

    if (data.status === 'disabled') {
      await revokeAllUserSessions(targetId);
      await db
        .update(endpoints)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(endpoints.userId, targetId));
    }

    await auditFromRequest(
      request,
      { id: auth.user.id, username: auth.user.username },
      {
        action: 'admin.user_status',
        resourceType: 'user',
        resourceId: targetId,
        detail: { username: target.username, status: data.status },
      },
    );
    return ok(null);
  } catch (error) {
    return handleApiError(error);
  }
}
