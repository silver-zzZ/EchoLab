import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  boolean,
} from 'drizzle-orm/pg-core';

export type RuleMatch = {
  method?: string;
  path?: string;
  pathPrefix?: string;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  bodyContains?: string;
};

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    username: varchar('username', { length: 64 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    nickname: varchar('nickname', { length: 64 }).notNull(),
    email: varchar('email', { length: 255 }),
    role: varchar('role', { length: 16 }).notNull().default('user'),
    status: varchar('status', { length: 16 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('users_username_unique').on(table.username)],
);

export const endpoints = pgTable(
  'endpoints',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    token: varchar('token', { length: 64 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('endpoints_token_unique').on(table.token),
    index('endpoints_user_idx').on(table.userId),
  ],
);

export const mockRules = pgTable(
  'mock_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    endpointId: uuid('endpoint_id')
      .notNull()
      .references(() => endpoints.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    priority: integer('priority').notNull().default(100),
    enabled: boolean('enabled').notNull().default(true),
    match: jsonb('match').$type<RuleMatch>().notNull().default({}),
    responseStatus: integer('response_status').notNull().default(200),
    responseHeaders: jsonb('response_headers').$type<Record<string, string>>().notNull().default({}),
    responseBody: text('response_body').notNull().default(''),
    delayMs: integer('delay_ms').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('mock_rules_endpoint_priority_idx').on(table.endpointId, table.priority)],
);

export const capturedRequests = pgTable(
  'captured_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    endpointId: uuid('endpoint_id')
      .notNull()
      .references(() => endpoints.id, { onDelete: 'cascade' }),
    method: varchar('method', { length: 10 }).notNull(),
    path: text('path').notNull(),
    query: jsonb('query').$type<Record<string, string | string[]>>().notNull().default({}),
    headers: jsonb('headers').$type<Record<string, string>>().notNull().default({}),
    body: text('body').notNull().default(''),
    bodySize: integer('body_size').notNull().default(0),
    contentType: text('content_type'),
    sourceIp: varchar('source_ip', { length: 64 }),
    matchedRuleId: uuid('matched_rule_id'),
    responseStatus: integer('response_status').notNull().default(200),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('captured_requests_endpoint_received_idx').on(table.endpointId, table.receivedAt),
  ],
);

export const replays = pgTable(
  'replays',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => capturedRequests.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetUrl: text('target_url').notNull(),
    responseStatus: integer('response_status'),
    durationMs: integer('duration_ms'),
    responseHeaders: jsonb('response_headers').$type<Record<string, string>>().notNull().default({}),
    responseBody: text('response_body').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('replays_request_idx').on(table.requestId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id'),
    username: varchar('username', { length: 64 }),
    action: varchar('action', { length: 64 }).notNull(),
    resourceType: varchar('resource_type', { length: 32 }),
    resourceId: varchar('resource_id', { length: 64 }),
    method: varchar('method', { length: 10 }),
    path: text('path'),
    ip: varchar('ip', { length: 64 }),
    userAgent: text('user_agent'),
    result: varchar('result', { length: 16 }).notNull().default('success'),
    detail: jsonb('detail').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_created_idx').on(table.createdAt),
    index('audit_logs_user_idx').on(table.userId, table.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type Endpoint = typeof endpoints.$inferSelect;
export type MockRule = typeof mockRules.$inferSelect;
export type CapturedRequest = typeof capturedRequests.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
