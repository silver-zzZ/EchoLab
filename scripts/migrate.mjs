import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

try {
  process.loadEnvFile('.env');
} catch {
  // .env is optional (e.g. inside Docker where env vars are injected)
}

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://echolab:echolab_dev_password@localhost:5432/echolab';

const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });

async function main() {
  const migrationsDir = path.resolve(process.cwd(), 'drizzle');
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migration directory not found: ${migrationsDir}`);
  }

  await sql`
    create table if not exists _echolab_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )
  `;

  const appliedRows = await sql`select name from _echolab_migrations`;
  const applied = new Set(appliedRows.map((row) => row.name));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const statements = content
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter(Boolean);
    console.log(`[migrate] applying ${file} (${statements.length} statements)`);
    await sql.begin(async (tx) => {
      for (const statement of statements) {
        await tx.unsafe(statement);
      }
      await tx`insert into _echolab_migrations (name) values (${file})`;
    });
    count += 1;
  }
  console.log(`[migrate] done, applied ${count} migration(s)`);
}

main()
  .catch((error) => {
    console.error('[migrate] failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end({ timeout: 5 }).catch(() => {});
  });
