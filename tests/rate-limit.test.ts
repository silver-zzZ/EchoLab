import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/redis', () => ({
  redis: {
    eval: vi.fn(),
    get: vi.fn(),
    del: vi.fn(),
  },
}));

import { redis } from '@/lib/redis';
import { checkRateLimit, recordLoginFailure } from '@/lib/rate-limit';

const evalMock = vi.mocked(redis.eval);

describe('rate-limit counters', () => {
  beforeEach(() => {
    evalMock.mockReset();
  });

  it('increments and sets the window in a single atomic script call', async () => {
    evalMock.mockResolvedValue(1);

    await expect(checkRateLimit('hook:abc:203.0.113.9', 2, 60)).resolves.toEqual({
      allowed: true,
      count: 1,
    });

    expect(evalMock).toHaveBeenCalledTimes(1);
    const [script, numKeys, key, window] = evalMock.mock.calls[0] as unknown as [
      string,
      number,
      string,
      string,
    ];
    expect(script).toContain("redis.call('INCR', KEYS[1])");
    expect(script).toContain("redis.call('EXPIRE', KEYS[1], ARGV[1])");
    expect(script).toContain("redis.call('TTL', KEYS[1]) == -1");
    expect(numKeys).toBe(1);
    expect(key).toBe('ratelimit:hook:abc:203.0.113.9');
    expect(window).toBe('60');
  });

  it('denies requests once the counter exceeds the limit', async () => {
    evalMock.mockResolvedValue(6);

    await expect(checkRateLimit('hook:abc:203.0.113.9', 5, 60)).resolves.toEqual({
      allowed: false,
      count: 6,
    });
  });

  it('records login failures with the login_fail namespace and its window', async () => {
    evalMock.mockResolvedValue(2);

    await expect(recordLoginFailure('alice:203.0.113.9', 900)).resolves.toBe(2);

    expect(evalMock).toHaveBeenCalledTimes(1);
    expect(evalMock).toHaveBeenCalledWith(
      expect.any(String),
      1,
      'ratelimit:login_fail:alice:203.0.113.9',
      '900',
    );
  });

  it('throws instead of misreading an unexpected Redis reply', async () => {
    evalMock.mockResolvedValue('not-a-number');

    await expect(checkRateLimit('hook:abc', 5, 60)).rejects.toThrow('Unexpected Redis rate-limit response');
  });
});
