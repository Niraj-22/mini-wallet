import { WalletError } from './errors.ts';
import type { User } from './user.ts';

export interface Transfer {
  readonly id: string;
  readonly fromUserId: string;
  readonly toUserId: string;
  readonly amountPaise: number;
  readonly createdAt: string;
}

/** Works out both new balances without changing either user. */
export function moveMoney(sender: User, receiver: User, amountPaise: number): { sender: User; receiver: User } {
  if (amountPaise > sender.balancePaise) {
    throw new WalletError('INSUFFICIENT_BALANCE', `${sender.name} does not have enough money for this transfer.`);
  }
  return {
    sender: { ...sender, balancePaise: sender.balancePaise - amountPaise },
    receiver: { ...receiver, balancePaise: receiver.balancePaise + amountPaise },
  };
}
