import postgres from 'postgres';

try {
  process.loadEnvFile('.env');
} catch {
  // optional
}

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://echolab:echolab_dev_password@localhost:5432/echolab';
const intervalSeconds = Math.max(10, Number(process.env.WORKER_INTERVAL_SECONDS ?? 60));
const retentionDays = Math.max(1, Number(process.env.CAPTURE_RETENTION_DAYS ?? 7));
const maxRequestsPerEndpoint = Math.max(100, Number(process.env.CAPTURE_MAX_PER_ENDPOINT ?? 1000));

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
let stopping = false;

function log(event, extra = {}) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), service: 'echolab-worker', event, ...extra }));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function cleanup() {
  const deletedEndpoints = await sql`
    delete from endpoints
    where expires_at is not null and expires_at < now()
    returning id
  `;
  const deletedOldRequests = await sql`
    delete from captured_requests
    where received_at < now() - (${retentionDays} * interval '1 day')
    returning id
  `;
  const trimmed = await sql`
    delete from captured_requests
    where id in (
      select id from (
        select id, row_number() over (partition by endpoint_id order by received_at desc, id desc) as rn
        from captured_requests
      ) ranked
      where rn > ${maxRequestsPerEndpoint}
    )
    returning id
  `;
  log('cleanup', {
    deletedExpiredEndpoints: deletedEndpoints.length,
    deletedOldRequests: deletedOldRequests.length,
    trimmedOverflowRequests: trimmed.length,
  });
}

async function main() {
  log('started', { intervalSeconds, retentionDays, maxRequestsPerEndpoint });
  while (!stopping) {
    try {
      await cleanup();
    } catch (error) {
      log('error', { message: error instanceof Error ? error.message : String(error) });
    }
    for (let i = 0; i < intervalSeconds && !stopping; i += 1) {
      await sleep(1000);
    }
  }
  log('stopped');
  await sql.end({ timeout: 5 }).catch(() => {});
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
  });
}

main().catch(async (error) => {
  console.error('[worker] fatal:', error);
  process.exitCode = 1;
  await sql.end({ timeout: 5 }).catch(() => {});
});
