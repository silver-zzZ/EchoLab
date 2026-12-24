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
import { hashPassword } from '@/lib/password';
import { registerSchema } from '@/lib/validators';
import { auditFromRequest } from '@/lib/audit';

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const data = await parseJsonBody(request, registerSchema);

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, data.username))
      .limit(1);
    if (existing.length > 0) {
      throw new ApiError(409, '用户名已被注册');
    }

    const passwordHash = await hashPassword(data.password);
    let created: { id: string; username: string };
    try {
      const [row] = await db
        .insert(users)
        .values({
          username: data.username,
          passwordHash,
          nickname: data.nickname ?? data.username,
          email: data.email ?? null,
          role: 'user',
          status: 'active',
        })
        .returning({ id: users.id, username: users.username });
      created = row;
    } catch (err) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        throw new ApiError(409, '用户名已被注册');
      }
      throw err;
    }

    await auditFromRequest(
      request,
      { id: created.id, username: created.username },
      { action: 'auth.register', resourceType: 'user', resourceId: created.id },
    );
    return ok(created, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
