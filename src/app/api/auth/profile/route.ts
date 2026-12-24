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

    const updates: Partial<typeof users.$inferInsert> = {
      nickname: data.nickname,
      updatedAt: new Date(),
    };
    if (data.email !== undefined) {
      updates.email = data.email;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, auth.user.id))
      .returning({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        email: users.email,
        role: users.role,
        status: users.status,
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
