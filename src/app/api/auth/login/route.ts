import type { NextRequest } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/db/schema';
import {
  ApiError,
  assertSameOrigin,
  getRequestMeta,
  handleApiError,
  ok,
  parseJsonBody,
} from '@/lib/api';
import { verifyPassword } from '@/lib/password';
import {
  clearLoginFailures,
  getLoginFailureCount,
  recordLoginFailure,
} from '@/lib/rate-limit';
import {
  createSession,
  setSessionCookie,
  type SessionUser,
} from '@/lib/auth';
import { env } from '@/lib/env';
import { loginSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const data = await parseJsonBody(request, loginSchema);
    const meta = getRequestMeta(request);
    const failKey = `${data.username.toLowerCase()}:${meta.ip}`;

    const failures = await getLoginFailureCount(failKey);
    if (failures >= env.loginMaxAttempts) {
      throw new ApiError(429, '登录失败次数过多，请稍后再试');
    }

    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.username, data.username), isNull(users.deletedAt)))
      .limit(1);

    const passwordOk = row ? await verifyPassword(row.passwordHash, data.password) : false;

    if (!row || !passwordOk) {
      await recordLoginFailure(failKey, env.loginWindowSeconds);
      await auditFromRequest(
        request,
        { id: row?.id ?? null, username: data.username },
        { action: 'auth.login', resourceType: 'user', resourceId: row?.id ?? null, result: 'failure' },
      );
      throw new ApiError(401, '用户名或密码错误');
    }

    if (row.status !== 'active') {
      await recordLoginFailure(failKey, env.loginWindowSeconds);
      await auditFromRequest(
        request,
        { id: row.id, username: row.username },
        {
          action: 'auth.login',
          resourceType: 'user',
          resourceId: row.id,
          result: 'failure',
          detail: { reason: 'account_disabled' },
        },
      );
      throw new ApiError(403, '该账号已被禁用，请联系管理员');
    }

    await clearLoginFailures(failKey);

    const user: SessionUser = {
      id: row.id,
      username: row.username,
      nickname: row.nickname,
      email: row.email,
      role: row.role as 'user' | 'admin',
      status: row.status,
    };
    const { token, sid } = await createSession(user, meta);
    const response = ok(user);
    setSessionCookie(response, token, request);

    await auditFromRequest(
      request,
      { id: user.id, username: user.username },
      { action: 'auth.login', resourceType: 'user', resourceId: user.id, detail: { sid: sid.slice(0, 6) } },
    );
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
