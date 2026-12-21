import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '@/db/schema';
import { env } from './env';

function createDb() {
  const client = postgres(env.databaseUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
  const db = drizzle(client, { schema });
  return { client, db };
}

const globalForDb = globalThis as unknown as {
  __echolabDb?: ReturnType<typeof createDb>;
};

export const dbConnection = globalForDb.__echolabDb ?? createDb();
if (process.env.NODE_ENV !== 'production') {
  globalForDb.__echolabDb = dbConnection;
}

export const db = dbConnection.db;
export const sqlClient = dbConnection.client;
export { schema };
