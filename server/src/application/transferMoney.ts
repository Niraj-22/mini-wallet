import { WalletError } from '../domain/errors.ts';
import { rupeesToPaise } from '../domain/money.ts';
import { moveMoney, type Transfer } from '../domain/transfer.ts';
import type { AccountStore, TransferStore, WalletEvents } from './ports.ts';
import { requireUser } from './requireUser.ts';

export interface TransferCommand {
  fromUserId: string;
  toUserId: string;
  /** In rupees, not yet validated. */
  amount: unknown;
}

interface TransferMoneyDeps {
  accounts: AccountStore;
  transfers: TransferStore;
  events: WalletEvents;
  createId: () => string;
  now: () => Date;
}

export class TransferMoney {
  private readonly deps: TransferMoneyDeps;

  constructor(deps: TransferMoneyDeps) {
    this.deps = deps;
  }

  /** Must stay synchronous (see ports.ts). Everything that can fail runs before the first change. */
  execute({ fromUserId, toUserId, amount }: TransferCommand): Transfer {
    const { accounts, transfers, events, createId, now } = this.deps;

    const amountPaise = rupeesToPaise(amount);
    if (fromUserId === toUserId) {
      throw new WalletError('SAME_USER', 'Sender and receiver must be different users.');
    }
    const moved = moveMoney(requireUser(accounts, fromUserId), requireUser(accounts, toUserId), amountPaise);
    const transfer: Transfer = { id: createId(), fromUserId, toUserId, amountPaise, createdAt: now().toISOString() };

    accounts.save(moved.sender, moved.receiver);
    transfers.add(transfer);
    events.publish();
    return transfer;
  }
}
