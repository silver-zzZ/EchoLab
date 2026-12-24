#!/usr/bin/env node
/**
 * End-to-end API & SSE smoke test for EchoLab.
 * Usage: BASE_URL=http://localhost node scripts/smoke.mjs
 */

const BASE_URL = (process.env.BASE_URL ?? 'http://localhost').replace(/\/$/, '');

let passedCount = 0;

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
  passedCount += 1;
  console.log(`  ok [${passedCount}] - ${message}`);
}

class Session {
  constructor(name) {
    this.name = name;
    this.cookie = '';
  }

  async request(path, options = {}) {
    const headers = new Headers(options.headers);
    if (this.cookie) headers.set('cookie', this.cookie);
    if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
    const response = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers,
      redirect: 'manual',
    });
    const setCookies = response.headers.getSetCookie?.() ?? [];
    if (setCookies.length > 0) {
      this.cookie = setCookies.map((item) => item.split(';')[0]).join('; ');
    }
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, headers: response.headers, text, json };
  }

  async login(username, password) {
    const res = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    assert(res.status === 200 && res.json?.code === 0, `${this.name} login succeeds`);
    assert(Boolean(this.cookie), `${this.name} received session cookie`);
    return res;
  }
}

async function testSseStream(demo, endpointId, hookUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${BASE_URL}/api/endpoints/${endpointId}/stream`, {
      headers: {
        cookie: demo.cookie,
        accept: 'text/event-stream',
      },
      signal: controller.signal,
    });
    assert(res.status === 200, 'GET /api/endpoints/{id}/stream returns 200');
    assert(
      (res.headers.get('content-type') ?? '').includes('text/event-stream'),
      'SSE stream returns text/event-stream content-type',
    );
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let connected = false;
    let triggerId = null;
    let pushedMatch = false;

    while (!pushedMatch) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        const eventMatch = frame.match(/^event:\s*(.+)$/m);
        const dataMatch = frame.match(/^data:\s*(.+)$/m);
        const eventName = eventMatch?.[1]?.trim();
        const dataStr = dataMatch?.[1]?.trim();

        if (eventName === 'connected' && !connected) {
          connected = true;
          const hookResp = await fetch(`${hookUrl}/sse-live-check`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ event: 'smoke.sse' }),
          });
          const hookBody = await hookResp.json();
          triggerId = hookBody.requestId ?? null;
        } else if (eventName === 'request' && dataStr) {
          const payload = JSON.parse(dataStr);
          if (triggerId && payload.id === triggerId) {
            pushedMatch = true;
            break;
          }
        }
      }
    }
    assert(connected, 'SSE stream emitted connected handshake event');
    assert(Boolean(triggerId) && pushedMatch, 'SSE stream pushed real-time captured request event');
    await reader.cancel().catch(() => {});
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

async function main() {
  console.log(`Smoke testing ${BASE_URL}`);

  const anon = new Session('anonymous');
  const health = await anon.request('/api/health');
  assert(health.status === 200 && health.json?.data?.status === 'UP', 'health endpoint is UP');
  assert(health.json?.data?.db === 'UP' && health.json?.data?.redis === 'UP', 'database and redis are UP');

  const unauthorized = await anon.request('/api/endpoints');
  assert(unauthorized.status === 401, 'unauthenticated /api/endpoints returns 401');

  const demo = new Session('demo');
  await demo.login('demo', 'Demo@12345');

  const me = await demo.request('/api/auth/me');
  assert(me.status === 200 && me.json?.data?.username === 'demo', 'GET /api/auth/me returns demo user');

  const createEp = await demo.request('/api/endpoints', {
    method: 'POST',
    body: JSON.stringify({ name: `Smoke Endpoint ${Date.now()}`, description: 'created by smoke test' }),
  });
  assert(createEp.status === 201 && createEp.json?.data?.hookPath, 'POST /api/endpoints creates an endpoint');
  const endpoint = createEp.json.data;
  const hookUrl = `${BASE_URL}${endpoint.hookPath}`;

  const hook1 = await fetch(hookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-smoke': 'yes' },
    body: JSON.stringify({ event: 'smoke.created', orderId: 1 }),
  });
  const hook1Json = await hook1.json();
  assert(hook1.status === 200 && hook1Json.received === true && hook1Json.requestId, 'hook endpoint accepts request');

  const listReq = await demo.request(`/api/endpoints/${endpoint.id}/requests?page=1&pageSize=10`);
  assert(
    listReq.status === 200 && listReq.json?.data?.records?.some((r) => r.id === hook1Json.requestId),
    'captured request is listed for the endpoint',
  );
  const capturedId = hook1Json.requestId;

  const detailReq = await demo.request(`/api/requests/${capturedId}`);
  assert(
    detailReq.status === 200 && detailReq.json?.data?.headers?.['x-smoke'] === 'yes',
    'captured request detail includes headers',
  );

  // Real-time SSE stream push verification
  await testSseStream(demo, endpoint.id, hookUrl);

  const createRule = await demo.request(`/api/endpoints/${endpoint.id}/rules`, {
    method: 'POST',
    body: JSON.stringify({
      name: 'smoke mock rule',
      priority: 10,
      enabled: true,
      match: { method: 'POST', bodyContains: 'needle' },
      response: {
        status: 201,
        headers: { 'Content-Type': 'application/json', 'X-Smoke-Response': 'mocked' },
        body: '{"mocked":true}',
        delayMs: 0,
      },
    }),
  });
  assert(createRule.status === 201, 'POST rule creates a mock rule');
  const rule = createRule.json.data;

  // Regression check: partial PUT { enabled: false/true } must preserve priority and match (Zod v4)
  const disableRule = await demo.request(`/api/rules/${rule.id}`, {
    method: 'PUT',
    body: JSON.stringify({ enabled: false }),
  });
  assert(
    disableRule.status === 200 &&
      disableRule.json?.data?.enabled === false &&
      disableRule.json?.data?.priority === 10 &&
      disableRule.json?.data?.match?.bodyContains === 'needle',
    'PUT /api/rules/{id} toggling enabled=false preserves priority and match criteria',
  );
  const enableRule = await demo.request(`/api/rules/${rule.id}`, {
    method: 'PUT',
    body: JSON.stringify({ enabled: true }),
  });
  assert(
    enableRule.status === 200 &&
      enableRule.json?.data?.enabled === true &&
      enableRule.json?.data?.priority === 10 &&
      enableRule.json?.data?.match?.bodyContains === 'needle',
    'PUT /api/rules/{id} toggling enabled=true preserves priority and match criteria',
  );

  // Regression check: HTTP 205 Reset Content null-body mock rule does not crash Response constructor
  const createRule205 = await demo.request(`/api/endpoints/${endpoint.id}/rules`, {
    method: 'POST',
    body: JSON.stringify({
      name: 'smoke 205 rule',
      priority: 5,
      enabled: true,
      match: { headers: { 'x-reset-test': '1' } },
      response: { status: 205, headers: {}, body: '', delayMs: 0 },
    }),
  });
  assert(createRule205.status === 201, 'POST rule creates HTTP 205 mock rule');
  const hook205 = await fetch(hookUrl, {
    method: 'POST',
    headers: { 'x-reset-test': '1' },
    body: 'reset',
  });
  assert(hook205.status === 205, 'HTTP 205 mock rule returns valid 205 null-body response');
  await demo.request(`/api/rules/${createRule205.json.data.id}`, { method: 'DELETE' });

  const hook2 = await fetch(hookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'smoke.needle' }),
  });
  const hook2Text = await hook2.text();
  assert(hook2.status === 201, 'matching request returns rule status 201');
  assert(hook2.headers.get('x-smoke-response') === 'mocked', 'matching request returns custom header');
  assert(hook2Text === '{"mocked":true}', 'matching request returns custom body');

  const listReq2 = await demo.request(`/api/endpoints/${endpoint.id}/requests?page=1&pageSize=10`);
  const matched = listReq2.json?.data?.records?.find((r) => r.matchedRuleId === rule.id);
  assert(Boolean(matched), 'request matched to rule is recorded');

  const hookSubpath = await fetch(`${hookUrl}/v1/orders/paid`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'smoke.needle', sub: true }),
  });
  assert(hookSubpath.status === 201, 'sub-path webhook /hook/{token}/v1/orders/paid matches rule and returns 201');

  const listEndpoints = await demo.request('/api/endpoints?page=1&pageSize=20');
  const epRow = listEndpoints.json?.data?.records?.find((e) => e.id === endpoint.id);
  assert(epRow && epRow.requestCount >= 5, 'GET /api/endpoints accurately counts captured requests including SSE and sub-paths');

  const replayBlocked = await demo.request(`/api/requests/${capturedId}/replay`, {
    method: 'POST',
    body: JSON.stringify({ targetUrl: 'http://127.0.0.1:80/' }),
  });
  assert(replayBlocked.status === 400 && replayBlocked.json?.code === 400, 'replay to loopback is blocked by SSRF guard with code 400');

  const sessions = await demo.request('/api/auth/sessions');
  assert(
    sessions.status === 200 && sessions.json?.data?.length >= 1 && sessions.json.data[0].id,
    'GET /api/auth/sessions lists active sessions',
  );

  const audit = await demo.request('/api/audit/me?page=1&pageSize=30');
  assert(
    audit.status === 200 &&
      audit.json?.data?.records?.some((r) => r.action === 'endpoint.create' && r.resourceId === endpoint.id),
    'audit log records endpoint.create for the exact created endpoint',
  );
  assert(
    audit.json?.data?.records?.some(
      (r) => r.action === 'request.replay' && r.resourceId === capturedId && r.result === 'failure',
    ),
    'audit log records blocked SSRF replay attempt for the exact request as failure',
  );

  const other = new Session('other');
  const regName = `smoke_${Date.now()}`;
  const reg = await other.request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username: regName, password: 'SmokeTest@12345', nickname: 'Smoke Other' }),
  });
  assert(reg.status === 201, 'register new user succeeds');
  await other.login(regName, 'SmokeTest@12345');
  const crossUserRead = await other.request(`/api/endpoints/${endpoint.id}`);
  assert(crossUserRead.status === 404, 'other user cannot read demo endpoint');
  const crossUserReplay = await other.request(`/api/requests/${capturedId}/replay`, {
    method: 'POST',
    body: JSON.stringify({ targetUrl: 'https://example.com/' }),
  });
  assert(crossUserReplay.status === 404, 'other user cannot replay demo request');

  const admin = new Session('admin');
  await admin.login('admin', 'Admin@12345');
  const stats = await admin.request('/api/admin/stats');
  assert(stats.status === 200 && stats.json?.data?.users >= 1, 'admin stats accessible to admin');
  const adminAsUser = await demo.request('/api/admin/users');
  assert(adminAsUser.status === 403, 'normal user cannot access /api/admin/users');

  const blockedUser = await admin.request(`/api/admin/users/${me.json.data.id}/status`, {
    method: 'GET',
  });
  assert(blockedUser.status === 405 || blockedUser.status === 404, 'admin user status endpoint rejects GET');

  // Admin create, partial edit (email preservation), disable, delete, re-register, self-delete lifecycle
  const managedUsername = `managed_${Date.now()}`;
  const adminCreate = await admin.request('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({
      username: managedUsername,
      password: 'ManagedUser@123',
      nickname: 'Before Edit',
      email: 'managed@echolab.local',
      role: 'user',
    }),
  });
  assert(adminCreate.status === 201 && adminCreate.json?.data?.id, 'POST /api/admin/users creates user');
  const managedId = adminCreate.json.data.id;

  const adminPartialPatch = await admin.request(`/api/admin/users/${managedId}`, {
    method: 'PATCH',
    body: JSON.stringify({ nickname: 'After Edit' }),
  });
  assert(
    adminPartialPatch.status === 200 &&
      adminPartialPatch.json?.data?.nickname === 'After Edit' &&
      adminPartialPatch.json?.data?.email === 'managed@echolab.local',
    'PATCH /api/admin/users/{id} without email preserves existing email',
  );

  const adminEmailPatch = await admin.request(`/api/admin/users/${managedId}`, {
    method: 'PATCH',
    body: JSON.stringify({ email: 'edited@echolab.local' }),
  });
  assert(
    adminEmailPatch.status === 200 && adminEmailPatch.json?.data?.email === 'edited@echolab.local',
    'PATCH /api/admin/users/{id} updates email when provided',
  );

  const adminDisable = await admin.request(`/api/admin/users/${managedId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'disabled' }),
  });
  assert(adminDisable.status === 200, 'PATCH /api/admin/users/{id}/status disables user');

  const disabledSession = new Session('disabled_check');
  const disabledLogin = await disabledSession.request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: managedUsername, password: 'ManagedUser@123' }),
  });
  assert(disabledLogin.status === 403, 'disabled user cannot login (403)');

  const adminDel = await admin.request(`/api/admin/users/${managedId}`, { method: 'DELETE' });
  assert(adminDel.status === 200, 'DELETE /api/admin/users/{id} soft-deletes user');

  // Re-registering the same username must succeed (ghost 409 regression check) + self-delete check
  const reReg = await disabledSession.request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username: managedUsername, password: 'ManagedUser@123', nickname: 'ReRegistered' }),
  });
  assert(reReg.status === 201, 'deleted username is released and can re-register cleanly');
  await disabledSession.login(managedUsername, 'ManagedUser@123');

  const selfDelWrongPass = await disabledSession.request('/api/auth/me', {
    method: 'DELETE',
    body: JSON.stringify({ password: 'WrongPassword!' }),
  });
  assert(selfDelWrongPass.status === 400, 'DELETE /api/auth/me rejects wrong password');

  const selfDelOk = await disabledSession.request('/api/auth/me', {
    method: 'DELETE',
    body: JSON.stringify({ password: 'ManagedUser@123' }),
  });
  assert(selfDelOk.status === 200, 'DELETE /api/auth/me self-cancels account');
  const afterSelfDel = await disabledSession.request('/api/auth/me');
  assert(afterSelfDel.status === 401, 'session is immediately revoked after self account deletion');

  if (reg.json?.data?.id) {
    await admin.request(`/api/admin/users/${reg.json.data.id}`, { method: 'DELETE' });
  }

  const delEndpoint = await demo.request(`/api/endpoints/${endpoint.id}`, { method: 'DELETE' });
  assert(delEndpoint.status === 200, 'DELETE endpoint succeeds');

  const logout = await demo.request('/api/auth/logout', { method: 'POST' });
  assert(logout.status === 200, 'logout succeeds');
  const afterLogout = await demo.request('/api/auth/me');
  assert(afterLogout.status === 401, 'session is invalid after logout');

  console.log(`\nSMOKE TEST PASSED (${passedCount} assertions)`);
}

main().catch((error) => {
  console.error('\nSMOKE TEST FAILED:', error);
  process.exit(1);
});
