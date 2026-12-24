import { describe, expect, it } from 'vitest';
import {
  adminUserUpdateSchema,
  profileUpdateSchema,
  ruleCreateSchema,
  ruleResponseSchema,
  ruleUpdateSchema,
} from '@/lib/validators';

describe('ruleUpdateSchema (Zod v4 partial semantics)', () => {
  it('does not inject create defaults when toggling enabled only', () => {
    const parsed = ruleUpdateSchema.parse({ enabled: false });
    expect(parsed.enabled).toBe(false);
    expect(parsed.priority).toBeUndefined();
    expect(parsed.match).toBeUndefined();
    expect(parsed.name).toBeUndefined();
    expect(parsed.response).toBeUndefined();
  });

  it('does not reset enabled or priority when updating name only', () => {
    const parsed = ruleUpdateSchema.parse({ name: 'Renamed Rule' });
    expect(parsed.name).toBe('Renamed Rule');
    expect(parsed.enabled).toBeUndefined();
    expect(parsed.priority).toBeUndefined();
    expect(parsed.match).toBeUndefined();
  });

  it('still applies create defaults on ruleCreateSchema', () => {
    const parsed = ruleCreateSchema.parse({
      name: 'New Rule',
      response: { status: 201 },
    });
    expect(parsed.priority).toBe(100);
    expect(parsed.enabled).toBe(true);
    expect(parsed.response.status).toBe(201);
    expect(parsed.response.delayMs).toBe(0);
  });
});

describe('ruleResponseSchema', () => {
  it('blocks Set-Cookie, Content-Length and Transfer-Encoding headers', () => {
    expect(
      ruleResponseSchema.safeParse({ status: 200, headers: { 'Set-Cookie': 'a=1' } }).success,
    ).toBe(false);
    expect(
      ruleResponseSchema.safeParse({ status: 200, headers: { 'Content-Length': '10' } }).success,
    ).toBe(false);
    expect(
      ruleResponseSchema.safeParse({ status: 200, headers: { 'Transfer-Encoding': 'chunked' } }).success,
    ).toBe(false);
  });

  it('accepts valid 205 Reset Content and custom headers', () => {
    const res = ruleResponseSchema.safeParse({
      status: 205,
      headers: { 'X-Custom': 'ok' },
      body: '',
      delayMs: 0,
    });
    expect(res.success).toBe(true);
  });
});

describe('partial email update semantics', () => {
  it('preserves undefined when email is omitted in adminUserUpdateSchema and profileUpdateSchema', () => {
    const adminPatch = adminUserUpdateSchema.parse({ role: 'admin' });
    expect(adminPatch.email).toBeUndefined();

    const profilePatch = profileUpdateSchema.parse({ nickname: 'Tester' });
    expect(profilePatch.email).toBeUndefined();
  });

  it('normalizes empty string or null to null when explicitly clearing email', () => {
    expect(adminUserUpdateSchema.parse({ email: '' }).email).toBeNull();
    expect(adminUserUpdateSchema.parse({ email: null }).email).toBeNull();
    expect(adminUserUpdateSchema.parse({ email: 'a@example.com' }).email).toBe('a@example.com');
  });
});
