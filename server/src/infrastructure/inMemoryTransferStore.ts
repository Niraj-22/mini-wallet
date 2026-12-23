import type { TransferStore } from '../application/ports.ts';
import type { Transfer } from '../domain/transfer.ts';

export class InMemoryTransferStore implements TransferStore {
  private readonly transfersByUser = new Map<string, Transfer[]>();

  add(transfer: Transfer): void {
    this.append(transfer.fromUserId, transfer);
    this.append(transfer.toUserId, transfer);
  }

  listByUser(userId: string): Transfer[] {
    return (this.transfersByUser.get(userId) ?? []).toReversed();
  }

  private append(userId: string, transfer: Transfer): void {
    const transfers = this.transfersByUser.get(userId);
    if (transfers) transfers.push(transfer);
    else this.transfersByUser.set(userId, [transfer]);
  }
}
