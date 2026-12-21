import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { redis } from '@/lib/redis';

export const dynamic = 'force-dynamic';

export async function GET() {
  let dbStatus = 'DOWN';
  let redisStatus = 'DOWN';
  try {
    await db.execute(sql`select 1`);
    dbStatus = 'UP';
  } catch {
    dbStatus = 'DOWN';
  }
  try {
    const pong = await redis.ping();
    redisStatus = pong === 'PONG' ? 'UP' : 'DOWN';
  } catch {
    redisStatus = 'DOWN';
  }
  const healthy = dbStatus === 'UP' && redisStatus === 'UP';
  return NextResponse.json(
    {
      code: healthy ? 0 : 503,
      message: healthy ? 'ok' : 'unhealthy',
      data: { status: healthy ? 'UP' : 'DOWN', db: dbStatus, redis: redisStatus },
    },
    { status: healthy ? 200 : 503 },
  );
}
