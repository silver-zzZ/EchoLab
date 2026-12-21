import { describe, expect, it } from 'vitest';
import { matchesRule, selectRule, type MatchInput } from '@/lib/hook-match';

const baseInput: MatchInput = {
  method: 'POST',
  path: '/hook/demo',
  query: { source: 'checkout', tag: ['a', 'b'] },
  headers: { 'X-Event': 'order.paid', 'Content-Type': 'application/json' },
  body: '{"event":"order.paid","orderId":1}',
};

describe('matchesRule', () => {
  it('matches an empty rule against any request', () => {
    expect(matchesRule({}, baseInput)).toBe(true);
  });

  it('matches method case-insensitively', () => {
    expect(matchesRule({ method: 'post' }, baseInput)).toBe(true);
    expect(matchesRule({ method: 'GET' }, baseInput)).toBe(false);
  });

  it('matches exact path and path prefix', () => {
    expect(matchesRule({ path: '/hook/demo' }, baseInput)).toBe(true);
    expect(matchesRule({ path: '/hook/other' }, baseInput)).toBe(false);
    expect(matchesRule({ pathPrefix: '/hook/' }, baseInput)).toBe(true);
    expect(matchesRule({ pathPrefix: '/api/' }, baseInput)).toBe(false);
  });

  it('matches query values including repeated keys', () => {
    expect(matchesRule({ query: { source: 'checkout' } }, baseInput)).toBe(true);
    expect(matchesRule({ query: { tag: 'b' } }, baseInput)).toBe(true);
    expect(matchesRule({ query: { tag: 'c' } }, baseInput)).toBe(false);
    expect(matchesRule({ query: { missing: 'x' } }, baseInput)).toBe(false);
  });

  it('matches headers case-insensitively by key and exactly by value', () => {
    expect(matchesRule({ headers: { 'x-event': 'order.paid' } }, baseInput)).toBe(true);
    expect(matchesRule({ headers: { 'X-EVENT': 'order.paid' } }, baseInput)).toBe(true);
    expect(matchesRule({ headers: { 'x-event': 'order.created' } }, baseInput)).toBe(false);
  });

  it('matches body substring', () => {
    expect(matchesRule({ bodyContains: '"order.paid"' }, baseInput)).toBe(true);
    expect(matchesRule({ bodyContains: 'refund' }, baseInput)).toBe(false);
  });
});

describe('selectRule', () => {
  it('picks the lowest priority enabled matching rule', () => {
    const rules = [
      { id: 'low', priority: 100, enabled: true, match: { method: 'POST' } },
      { id: 'high', priority: 10, enabled: true, match: { bodyContains: 'order.paid' } },
      { id: 'disabled', priority: 1, enabled: false, match: {} },
      { id: 'nomatch', priority: 5, enabled: true, match: { method: 'DELETE' } },
    ];
    expect(selectRule(rules, baseInput)?.id).toBe('high');
  });

  it('returns null when nothing matches', () => {
    const rules = [{ id: 'a', priority: 1, enabled: true, match: { method: 'GET' } }];
    expect(selectRule(rules, baseInput)).toBeNull();
  });
});
