import { redis } from './redis';

const FIXED_WINDOW_INCR_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
`;

async function incrFixedWindow(redisKey: string, windowSeconds: number): Promise<number> {
  const raw = await redis.eval(FIXED_WINDOW_INCR_SCRIPT, 1, redisKey, String(windowSeconds));
  return Number(raw);
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; count: number }> {
  const redisKey = `ratelimit:${key}`;
  const count = await incrFixedWindow(redisKey, windowSeconds);
  return { allowed: count <= limit, count };
}

export async function getLoginFailureCount(key: string): Promise<number> {
  const raw = await redis.get(`ratelimit:login_fail:${key}`);
  return raw ? Number.parseInt(raw, 10) || 0 : 0;
}

export async function recordLoginFailure(key: string, windowSeconds: number): Promise<number> {
  const redisKey = `ratelimit:login_fail:${key}`;
  return incrFixedWindow(redisKey, windowSeconds);
}

export async function clearLoginFailures(key: string): Promise<void> {
  await redis.del(`ratelimit:login_fail:${key}`);
}
