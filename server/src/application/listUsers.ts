import type { User } from '../domain/user.ts';
import type { WalletReader } from './ports.ts';

export class ListUsers {
  private readonly wallet: WalletReader;

  constructor(wallet: WalletReader) {
    this.wallet = wallet;
  }

  execute(): Promise<User[]> {
    return this.wallet.listUsers();
  }
}
