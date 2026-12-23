import type { Transfer } from '../domain/transfer.ts';
import type { AccountStore, TransferStore } from './ports.ts';
import { requireUser } from './requireUser.ts';

export class ListTransactions {
  private readonly accounts: AccountStore;
  private readonly transfers: TransferStore;

  constructor(accounts: AccountStore, transfers: TransferStore) {
    this.accounts = accounts;
    this.transfers = transfers;
  }

  execute(userId: string): Transfer[] {
    return this.transfers.listByUser(requireUser(this.accounts, userId).id);
  }
}
