import { WalletError } from '../domain/errors.ts';
import type { User } from '../domain/user.ts';
import type { AccountStore } from './ports.ts';

export function requireUser(accounts: AccountStore, id: string): User {
  const user = accounts.find(id);
  if (!user) throw new WalletError('USER_NOT_FOUND', 'User not found.');
  return user;
}
