import { randomUUID } from 'node:crypto';
import pg from 'pg';

const SERVER_URL = process.env.TEST_DATABASE_URL ?? 'postgres://wallet:wallet@127.0.0.1:5433/wallet';

export interface TestDatabase {
  /** Connects to a schema of its own, so tests never share data. */
  url: string;
  drop(): Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  await runOnce(`CREATE SCHEMA ${schema}`);
  const url = new URL(SERVER_URL);
  url.searchParams.set('options', `-c search_path=${schema}`);
  return { url: url.href, drop: () => runOnce(`DROP SCHEMA ${schema} CASCADE`) };
}

async function runOnce(sql: string) {
  const client = new pg.Client(SERVER_URL);
  try {
    await client.connect();
    await client.query("SET client_min_messages = 'warning'");
    await client.query(sql);
  } catch (error) {
    throw new Error(`Tests need Postgres. Start it with "npm run db:up", or set TEST_DATABASE_URL.`, { cause: error });
  } finally {
    await client.end().catch(() => {});
  }
}
