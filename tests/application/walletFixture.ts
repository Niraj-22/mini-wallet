import { IdempotentExecutor } from '../../server/src/application/idempotentExecutor.ts';
import { ListTransactions } from '../../server/src/application/listTransactions.ts';
import { ListUsers } from '../../server/src/application/listUsers.ts';
import { TransferMoney, type TransferCommand } from '../../server/src/application/transferMoney.ts';
import { InMemoryEventBus } from '../../server/src/infrastructure/eventBus.ts';
import { PostgresWallet } from '../../server/src/infrastructure/postgres/postgresWallet.ts';
import { createSeededDatabase } from '../support/walletApp.ts';

/** Predictable ids: number 1 is 00000000-0000-4000-8000-000000000001. */
export const transferId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A seeded wallet whose clock never moves, so ordering cannot lean on timestamps. */
export async function createWallet() {
  const { pool } = await createSeededDatabase();
  const wallet = new PostgresWallet(pool);
  const events = new InMemoryEventBus();
  let nextId = 1;
  const transferMoney = new TransferMoney({
    events,
    createId: () => transferId(nextId++),
    now: () => new Date('2026-01-01T00:00:00.000Z'),
  });
  const listUsers = new ListUsers(wallet);
  return {
    events,
    unitOfWork: wallet,
    transferMoney,
    idempotent: new IdempotentExecutor(wallet),
    listTransactions: new ListTransactions(wallet),
    transfer: (command: TransferCommand) => wallet.run((transaction) => transferMoney.execute(transaction, command)),
    balances: async () => (await listUsers.execute()).map((user) => user.balancePaise),
  };
}
