import Redis from 'ioredis';
import { env } from './env';

function createRedisClient() {
  return new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    connectTimeout: 5000,
  });
}

const globalForRedis = globalThis as unknown as {
  __echolabRedis?: Redis;
};

export const redis = globalForRedis.__echolabRedis ?? createRedisClient();
if (process.env.NODE_ENV !== 'production') {
  globalForRedis.__echolabRedis = redis;
}

/** Creates a dedicated connection (used for pub/sub and long-lived SSE streams). */
export function createRedis() {
  return createRedisClient();
}
