import type { NextRequest } from 'next/server';
import { isNull, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLogs, capturedRequests, endpoints, replays, users } from '@/db/schema';
import { handleApiError, ok } from '@/lib/api';
import { requireApiAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireApiAdmin(request);

    const [[userCount], [endpointCount], [requestCount], [replayCount], [auditCount]] =
      await Promise.all([
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(users)
          .where(isNull(users.deletedAt)),
        db.select({ total: sql<number>`count(*)::int` }).from(endpoints),
        db.select({ total: sql<number>`count(*)::int` }).from(capturedRequests),
        db.select({ total: sql<number>`count(*)::int` }).from(replays),
        db.select({ total: sql<number>`count(*)::int` }).from(auditLogs),
      ]);

    const trendRows = await db.execute(sql`
      select to_char(received_at::date, 'YYYY-MM-DD') as day, count(*)::int as count
      from ${capturedRequests}
      where received_at >= now() - interval '7 days'
      group by received_at::date
      order by received_at::date asc
    `);
    const trend = (trendRows as unknown as Array<{ day: string; count: number }>).map(
      (row) => ({ day: row.day, count: Number(row.count) }),
    );

    return ok({
      users: userCount?.total ?? 0,
      endpoints: endpointCount?.total ?? 0,
      requests: requestCount?.total ?? 0,
      replays: replayCount?.total ?? 0,
      auditLogs: auditCount?.total ?? 0,
      trend,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
