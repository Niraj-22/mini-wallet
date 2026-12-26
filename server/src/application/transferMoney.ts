import { userNotFound, WalletError } from '../domain/errors.ts';
import { rupeesToPaise } from '../domain/money.ts';
import { moveMoney, type Transfer } from '../domain/transfer.ts';
import type { WalletEvents, WalletTransaction } from './ports.ts';

export interface TransferCommand {
  fromUserId: string;
  toUserId: string;
  /** In rupees, not yet validated. */
  amount: unknown;
}

interface TransferMoneyDeps {
  events: WalletEvents;
  createId: () => string;
  now: () => Date;
}

export class TransferMoney {
  private readonly deps: TransferMoneyDeps;

  constructor(deps: TransferMoneyDeps) {
    this.deps = deps;
  }

  /** Breaks no rule after the first change, so a WalletError always means nothing was changed. */
  async execute(transaction: WalletTransaction, { fromUserId, toUserId, amount }: TransferCommand): Promise<Transfer> {
    const { events, createId, now } = this.deps;

    const amountPaise = rupeesToPaise(amount);
    if (fromUserId === toUserId) {
      throw new WalletError('SAME_USER', 'Sender and receiver must be different users.');
    }
    // Balances are read under lock, so they cannot change before they are saved.
    const users = await transaction.lockUsers(fromUserId, toUserId);
    const sender = users.find((user) => user.id === fromUserId);
    const receiver = users.find((user) => user.id === toUserId);
    if (!sender || !receiver) throw userNotFound();

    const moved = moveMoney(sender, receiver, amountPaise);
    const transfer: Transfer = { id: createId(), fromUserId, toUserId, amountPaise, createdAt: now().toISOString() };
    await transaction.saveBalances(moved.sender, moved.receiver);
    await transaction.addTransfer(transfer);
    transaction.afterCommit(() => events.publish());
    return transfer;
  }
}
