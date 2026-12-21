import { redis } from './redis';

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; count: number }> {
  const redisKey = `ratelimit:${key}`;
  const count = await redis.incr(redisKey);
  if (count === 1) {
    await redis.expire(redisKey, windowSeconds);
  }
  return { allowed: count <= limit, count };
}

export async function getLoginFailureCount(key: string): Promise<number> {
  const raw = await redis.get(`ratelimit:login_fail:${key}`);
  return raw ? Number.parseInt(raw, 10) || 0 : 0;
}

export async function recordLoginFailure(key: string, windowSeconds: number): Promise<number> {
  const redisKey = `ratelimit:login_fail:${key}`;
  const count = await redis.incr(redisKey);
  if (count === 1) await redis.expire(redisKey, windowSeconds);
  return count;
}

export async function clearLoginFailures(key: string): Promise<void> {
  await redis.del(`ratelimit:login_fail:${key}`);
}
