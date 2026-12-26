import type { StoredResponse, UnitOfWork, WalletTransaction } from './ports.ts';

/** Runs an operation at most once per key. The first response is final. */
export class IdempotentExecutor {
  private readonly unitOfWork: UnitOfWork;

  constructor(unitOfWork: UnitOfWork) {
    this.unitOfWork = unitOfWork;
  }

  /** The key and the operation's changes are saved together. If the operation throws, neither is. */
  execute(
    key: string,
    operation: (transaction: WalletTransaction) => Promise<StoredResponse>,
  ): Promise<{ response: StoredResponse; replayed: boolean }> {
    return this.unitOfWork.run(async (transaction) => {
      const remembered = await transaction.claimKey(key);
      if (remembered) return { response: remembered, replayed: true };

      const response = await operation(transaction);
      await transaction.completeKey(key, response);
      return { response, replayed: false };
    });
  }
}
