import { redis } from './redis';

/**
 * INCR and set the window expiry inside one Lua script so the two operations
 * are atomic. Separate INCR/EXPIRE commands leave a crash window in which the
 * counter exists forever without a TTL, permanently locking the client out.
 *
 * `TTL == -1` also repairs counters created by older releases without expiry.
 */
const INCR_WITH_WINDOW = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return count
`;

async function incrementWithWindow(redisKey: string, windowSeconds: number): Promise<number> {
  const result = await redis.eval(INCR_WITH_WINDOW, 1, redisKey, String(windowSeconds));
  const count = Number(result);
  if (!Number.isFinite(count)) {
    throw new Error('Unexpected Redis rate-limit response');
  }
  return count;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; count: number }> {
  const redisKey = `ratelimit:${key}`;
  const count = await incrementWithWindow(redisKey, windowSeconds);
  return { allowed: count <= limit, count };
}

export async function getLoginFailureCount(key: string): Promise<number> {
  const raw = await redis.get(`ratelimit:login_fail:${key}`);
  return raw ? Number.parseInt(raw, 10) || 0 : 0;
}

export async function recordLoginFailure(key: string, windowSeconds: number): Promise<number> {
  const redisKey = `ratelimit:login_fail:${key}`;
  return incrementWithWindow(redisKey, windowSeconds);
}

export async function clearLoginFailures(key: string): Promise<void> {
  await redis.del(`ratelimit:login_fail:${key}`);
}
