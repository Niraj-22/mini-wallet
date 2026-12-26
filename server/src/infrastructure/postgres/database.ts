import pg from 'pg';
import { StorageUnavailableError } from '../../application/ports.ts';

const MAX_CONNECTIONS = 10;
const CONNECT_TIMEOUT_MS = 5_000;

/** SQLSTATE classes and codes for trouble that may pass, as opposed to bugs in our SQL. */
const TEMPORARY = /^(08|53|57)|^(40001|40P01|55P03|25P03)$/;

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString, max: MAX_CONNECTIONS, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
  // An idle connection can drop at any time. Unhandled, that would crash the process; the pool replaces it.
  pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
  return pool;
}

/** Runs a query, and tells temporary database trouble apart from bugs. */
export async function query<Row extends pg.QueryResultRow>(
  connection: pg.Pool | pg.PoolClient,
  sql: string,
  values?: unknown[],
): Promise<Row[]> {
  try {
    return (await connection.query<Row>(sql, values)).rows;
  } catch (error) {
    throw describeFailure(error);
  }
}

/** Runs work in one transaction: all of it is saved, or none. */
export async function inTransaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
  begin = 'BEGIN',
): Promise<T> {
  const client = await pool.connect().catch((error: unknown) => {
    throw describeFailure(error);
  });
  // Without a listener, losing the connection between two queries would crash the process.
  const ignore = () => {};
  client.on('error', ignore);
  let broken = false;
  try {
    await query(client, begin);
    const result = await work(client);
    await query(client, 'COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    client.off('error', ignore);
    client.release(broken);
  }
}

function describeFailure(error: unknown): unknown {
  // Errors that did not come from Postgres itself are connection problems.
  const temporary = !(error instanceof pg.DatabaseError) || TEMPORARY.test(error.code ?? '');
  if (!temporary) return error;
  const { code, message } = error as NodeJS.ErrnoException;
  const reason = [code, message].filter(Boolean).join(' ');
  return new StorageUnavailableError(`Database unavailable: ${reason}`, { cause: error });
}
