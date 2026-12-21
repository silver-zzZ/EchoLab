function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://echolab:echolab_dev_password@localhost:5432/echolab',
  redisUrl: process.env.REDIS_URL ?? 'redis://:echolab_redis_dev_password@localhost:6379',
  sessionSecret:
    process.env.SESSION_SECRET ?? 'dev-only-insecure-session-secret-change-me-please-32bytes',
  sessionTtlSeconds: intEnv('SESSION_TTL_SECONDS', 1800),
  sessionCookieMaxAge: intEnv('SESSION_COOKIE_MAX_AGE', 604800),
  captureRetentionDays: intEnv('CAPTURE_RETENTION_DAYS', 7),
  captureMaxBodyBytes: intEnv('CAPTURE_MAX_BODY_BYTES', 262144),
  loginMaxAttempts: intEnv('LOGIN_MAX_ATTEMPTS', 5),
  loginWindowSeconds: intEnv('LOGIN_WINDOW_SECONDS', 900),
  hookRateLimitPerMinute: intEnv('HOOK_RATE_LIMIT_PER_MINUTE', 120),
  workerIntervalSeconds: intEnv('WORKER_INTERVAL_SECONDS', 60),
  ssrfAllowHosts: (process.env.SSRF_ALLOW_HOSTS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean),
};
