import type { User } from '../domain/user.ts';
import type { AccountStore } from './ports.ts';

export class ListUsers {
  private readonly accounts: AccountStore;

  constructor(accounts: AccountStore) {
    this.accounts = accounts;
  }

  execute(): User[] {
    return this.accounts.list();
  }
}
