import { userNotFound } from '../domain/errors.ts';
import type { Transfer } from '../domain/transfer.ts';
import type { WalletReader } from './ports.ts';

export class ListTransactions {
  private readonly wallet: WalletReader;

  constructor(wallet: WalletReader) {
    this.wallet = wallet;
  }

  async execute(userId: string): Promise<Transfer[]> {
    if (!(await this.wallet.findUser(userId))) throw userNotFound();
    return this.wallet.listTransfers(userId);
  }
}
