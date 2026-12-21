import type { RuleMatch } from '@/db/schema';

export type MatchInput = {
  method: string;
  path: string;
  query: Record<string, string | string[]>;
  headers: Record<string, string>;
  body: string;
};

export type MatchableRule = {
  id: string;
  endpointId?: string;
  name?: string;
  priority: number;
  enabled: boolean;
  match: RuleMatch;
};

function normalizeHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    out[key.toLowerCase()] = value;
  }
  return out;
}

export function matchesRule(match: RuleMatch, input: MatchInput): boolean {
  if (match.method) {
    if (match.method.trim().toUpperCase() !== input.method.toUpperCase()) return false;
  }
  if (match.path) {
    if (input.path !== match.path) return false;
  }
  if (match.pathPrefix) {
    if (!input.path.startsWith(match.pathPrefix)) return false;
  }
  if (match.query) {
    for (const [key, expected] of Object.entries(match.query)) {
      const actual = input.query[key];
      if (actual === undefined) return false;
      const values = Array.isArray(actual) ? actual : [actual];
      if (!values.includes(expected)) return false;
    }
  }
  if (match.headers) {
    const inputHeaders = normalizeHeaders(input.headers);
    for (const [key, expected] of Object.entries(match.headers)) {
      const actual = inputHeaders[key.toLowerCase()];
      if (actual === undefined || actual !== expected) return false;
    }
  }
  if (match.bodyContains) {
    if (!input.body.includes(match.bodyContains)) return false;
  }
  return true;
}

/** Returns the first matching enabled rule ordered by priority ascending (then original order). */
export function selectRule<T extends MatchableRule>(rules: T[], input: MatchInput): T | null {
  const ordered = [...rules]
    .filter((rule) => rule.enabled)
    .sort((a, b) => a.priority - b.priority);
  for (const rule of ordered) {
    if (matchesRule(rule.match ?? {}, input)) return rule;
  }
  return null;
}
