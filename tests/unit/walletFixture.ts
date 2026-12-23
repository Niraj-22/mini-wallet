import { ListTransactions } from '../../server/src/application/listTransactions.ts';
import { ListUsers } from '../../server/src/application/listUsers.ts';
import { TransferMoney } from '../../server/src/application/transferMoney.ts';
import { InMemoryEventBus } from '../../server/src/infrastructure/eventBus.ts';
import { InMemoryAccountStore } from '../../server/src/infrastructure/inMemoryAccountStore.ts';
import { InMemoryTransferStore } from '../../server/src/infrastructure/inMemoryTransferStore.ts';
import { seedUsers } from '../../server/src/infrastructure/seed.ts';

/** A seeded wallet whose clock never moves, so ordering cannot lean on timestamps. */
export function createWallet() {
  const accounts = new InMemoryAccountStore(seedUsers());
  const transfers = new InMemoryTransferStore();
  const events = new InMemoryEventBus();
  let nextId = 1;
  const transferMoney = new TransferMoney({
    accounts,
    transfers,
    events,
    createId: () => `t${nextId++}`,
    now: () => new Date('2026-01-01T00:00:00.000Z'),
  });
  const listUsers = new ListUsers(accounts);
  return {
    events,
    transferMoney,
    listUsers,
    listTransactions: new ListTransactions(accounts, transfers),
    balances: () => listUsers.execute().map((user) => user.balancePaise),
  };
}
