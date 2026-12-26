import { createHash } from 'node:crypto';
import type pg from 'pg';
import type { StoredResponse, UnitOfWork, WalletReader, WalletTransaction } from '../../application/ports.ts';
import type { Transfer } from '../../domain/transfer.ts';
import type { User } from '../../domain/user.ts';
import { inTransaction, query } from './database.ts';

const USER_COLUMNS = 'id, name, balance_paise AS "balancePaise"';

/** Well under the client's 10-second limit, so a stuck transfer is undone before the client gives up. */
const BEGIN = `
  BEGIN;
  SET LOCAL lock_timeout = '5s';
  SET LOCAL statement_timeout = '5s';
  SET LOCAL idle_in_transaction_session_timeout = '5s'`;

export class PostgresWallet implements WalletReader, UnitOfWork {
  private readonly pool: pg.Pool;

  constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  listUsers(): Promise<User[]> {
    return query<User>(this.pool, `SELECT ${USER_COLUMNS} FROM accounts ORDER BY id`);
  }

  async findUser(id: string): Promise<User | undefined> {
    if (!isStorable(id)) return undefined;
    const [user] = await query<User>(this.pool, `SELECT ${USER_COLUMNS} FROM accounts WHERE id = $1`, [id]);
    return user;
  }

  async listTransfers(userId: string): Promise<Transfer[]> {
    const rows = await query<Omit<Transfer, 'createdAt'> & { createdAt: Date }>(
      this.pool,
      `SELECT id, from_user_id AS "fromUserId", to_user_id AS "toUserId",
              amount_paise AS "amountPaise", created_at AS "createdAt"
         FROM transfers
        WHERE from_user_id = $1 OR to_user_id = $1
        ORDER BY sequence DESC`,
      [userId],
    );
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }

  async run<T>(work: (transaction: WalletTransaction) => Promise<T>): Promise<T> {
    const afterCommit: (() => void)[] = [];
    const result = await inTransaction(
      this.pool,
      (client) => work(new PostgresTransaction(client, afterCommit)),
      BEGIN,
    );
    for (const action of afterCommit) action();
    return result;
  }
}

class PostgresTransaction implements WalletTransaction {
  private readonly client: pg.PoolClient;
  private readonly actions: (() => void)[];

  constructor(client: pg.PoolClient, actions: (() => void)[]) {
    this.client = client;
    this.actions = actions;
  }

  async claimKey(key: string): Promise<StoredResponse | undefined> {
    // If another transaction has inserted the key, Postgres makes this wait until that one ends.
    const claimed = await query(
      this.client,
      'INSERT INTO idempotency_keys (key_hash) VALUES ($1) ON CONFLICT DO NOTHING RETURNING 1',
      [hash(key)],
    );
    if (claimed.length > 0) return undefined;
    const [response] = await query<StoredResponse>(
      this.client,
      'SELECT status, body FROM idempotency_keys WHERE key_hash = $1',
      [hash(key)],
    );
    if (!response) throw new Error('An idempotency key disappeared while it was being read.');
    return response;
  }

  async completeKey(key: string, { status, body }: StoredResponse): Promise<void> {
    await query(this.client, 'UPDATE idempotency_keys SET status = $2, body = $3 WHERE key_hash = $1', [
      hash(key),
      status,
      body,
    ]);
  }

  /** Always locks in id order, so opposite transfers wait for each other instead of deadlocking. */
  lockUsers(...ids: string[]): Promise<User[]> {
    return query<User>(this.client, `SELECT ${USER_COLUMNS} FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE`, [
      ids.filter(isStorable),
    ]);
  }

  /** One statement, because every round trip here keeps other transfers waiting for the locks. */
  async saveBalances(...users: User[]): Promise<void> {
    await query(
      this.client,
      `UPDATE accounts SET balance_paise = changed.balance_paise
         FROM unnest($1::text[], $2::integer[]) AS changed (id, balance_paise)
        WHERE accounts.id = changed.id`,
      [users.map((user) => user.id), users.map((user) => user.balancePaise)],
    );
  }

  async addTransfer({ id, fromUserId, toUserId, amountPaise, createdAt }: Transfer): Promise<void> {
    await query(
      this.client,
      `INSERT INTO transfers (id, from_user_id, to_user_id, amount_paise, created_at) VALUES ($1, $2, $3, $4, $5)`,
      [id, fromUserId, toUserId, amountPaise, createdAt],
    );
  }

  afterCommit(action: () => void): void {
    this.actions.push(action);
  }
}

const hash = (key: string) => createHash('sha256').update(key).digest();

/** Postgres text cannot contain NUL, so no user has such an id. */
const isStorable = (id: string) => !id.includes('\0');
