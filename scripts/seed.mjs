import postgres from 'postgres';
import { hash } from '@node-rs/argon2';

try {
  process.loadEnvFile('.env');
} catch {
  // optional
}

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://echolab:echolab_dev_password@localhost:5432/echolab';
const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });

async function ensureUser({ username, password, nickname, email, role }) {
  const existing = await sql`select id from users where username = ${username} limit 1`;
  if (existing.length > 0) {
    return { id: existing[0].id, created: false };
  }
  const passwordHash = await hash(password, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  const [row] = await sql`
    insert into users (username, password_hash, nickname, email, role, status)
    values (${username}, ${passwordHash}, ${nickname}, ${email}, ${role}, 'active')
    returning id
  `;
  return { id: row.id, created: true };
}

async function main() {
  const admin = await ensureUser({
    username: 'admin',
    password: 'Admin@12345',
    nickname: '平台管理员',
    email: 'admin@echolab.local',
    role: 'admin',
  });
  const demo = await ensureUser({
    username: 'demo',
    password: 'Demo@12345',
    nickname: '演示用户',
    email: 'demo@echolab.local',
    role: 'user',
  });

  let demoEndpointId = null;
  const existingEndpoints = await sql`
    select id from endpoints where user_id = ${demo.id} order by created_at asc limit 1
  `;
  if (existingEndpoints.length === 0) {
    const [endpoint] = await sql`
      insert into endpoints (user_id, name, description, token, is_active)
      values (
        ${demo.id},
        '订单支付回调 Demo',
        '种子数据：用于演示 Webhook 实时捕获与 Mock 规则',
        'demo_order_webhook01',
        true
      )
      returning id
    `;
    demoEndpointId = endpoint.id;

    const ruleMatch = { method: 'POST', headers: { 'x-event': 'order.paid' } };
    const ruleHeaders = { 'Content-Type': 'application/json' };
    const ruleBody = JSON.stringify({ code: 0, message: 'accepted by echolab mock' });
    const [rule] = await sql`
      insert into mock_rules (
        endpoint_id, name, priority, enabled, match,
        response_status, response_headers, response_body, delay_ms
      ) values (
        ${demoEndpointId},
        '订单支付成功回调',
        10,
        true,
        ${JSON.stringify(ruleMatch)}::jsonb,
        200,
        ${JSON.stringify(ruleHeaders)}::jsonb,
        ${ruleBody},
        0
      )
      returning id
    `;

    const now = Date.now();
    const samples = [
      {
        method: 'POST',
        path: '/hook/demo_order_webhook01',
        query: { source: 'checkout' },
        headers: {
          'content-type': 'application/json',
          'user-agent': 'echolab-demo-sender/1.0',
          'x-event': 'order.paid',
        },
        body: JSON.stringify({ event: 'order.paid', orderId: 10086, amount: 99.5 }),
        matchedRuleId: rule.id,
        hoursAgo: 1,
      },
      {
        method: 'POST',
        path: '/hook/demo_order_webhook01',
        query: {},
        headers: {
          'content-type': 'application/json',
          'user-agent': 'echolab-demo-sender/1.0',
          'x-event': 'order.created',
        },
        body: JSON.stringify({ event: 'order.created', orderId: 10087, amount: 28 }),
        matchedRuleId: null,
        hoursAgo: 4,
      },
      {
        method: 'GET',
        path: '/hook/demo_order_webhook01',
        query: { ping: '1' },
        headers: { 'user-agent': 'curl/8.0' },
        body: '',
        matchedRuleId: null,
        hoursAgo: 26,
      },
      {
        method: 'POST',
        path: '/hook/demo_order_webhook01',
        query: { source: 'checkout' },
        headers: {
          'content-type': 'application/json',
          'user-agent': 'echolab-demo-sender/1.0',
          'x-event': 'order.paid',
        },
        body: JSON.stringify({ event: 'order.paid', orderId: 10088, amount: 199 }),
        matchedRuleId: rule.id,
        hoursAgo: 50,
      },
    ];

    for (const sample of samples) {
      const receivedAt = new Date(now - sample.hoursAgo * 3600 * 1000);
      await sql`
        insert into captured_requests (
          endpoint_id, method, path, query, headers, body, body_size,
          content_type, source_ip, matched_rule_id, response_status, received_at
        ) values (
          ${demoEndpointId},
          ${sample.method},
          ${sample.path},
          ${JSON.stringify(sample.query)}::jsonb,
          ${JSON.stringify(sample.headers)}::jsonb,
          ${sample.body},
          ${new TextEncoder().encode(sample.body).byteLength},
          ${sample.headers['content-type'] ?? null},
          '127.0.0.1',
          ${sample.matchedRuleId},
          200,
          ${receivedAt}
        )
      `;
    }
  }

  const existingSeedLog = await sql`
    select id from audit_logs where action = 'system.seed' limit 1
  `;
  if (existingSeedLog.length === 0) {
    await sql`
      insert into audit_logs (user_id, username, action, resource_type, method, path, ip, result, detail)
      values (
        ${admin.id}, 'admin', 'system.seed', 'system', 'POST', '/seed', '127.0.0.1', 'success',
        ${JSON.stringify({ demoEndpointId, note: 'initial seed data' })}::jsonb
      )
    `;
  }

  console.log('[seed] completed');
  console.log(`[seed] admin created=${admin.created} username=admin password=Admin@12345`);
  console.log(`[seed] demo  created=${demo.created} username=demo  password=Demo@12345`);
}

main()
  .catch((error) => {
    console.error('[seed] failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end({ timeout: 5 }).catch(() => {});
  });
