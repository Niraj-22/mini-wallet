import type { TransferAttempt } from '../../api/client';
import { findPerson } from '../../lib/people';

const STORAGE_KEY = 'wallet.unconfirmedTransfer';

/** Keeps an attempt across reloads until it gets a definite answer. Storage may be blocked; then only a reload loses it. */
export const savedAttempt = {
  save(attempt: TransferAttempt) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(attempt));
    } catch {
      /* The attempt is still held in memory. */
    }
  },

  clear() {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* Nothing could have been saved. */
    }
  },

  load(): TransferAttempt | undefined {
    try {
      const attempt: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
      return isAttempt(attempt) ? attempt : undefined;
    } catch {
      return undefined;
    }
  },
};

function isAttempt(value: unknown): value is TransferAttempt {
  const { key, request } = (value ?? {}) as Partial<TransferAttempt>;
  return (
    typeof key === 'string' &&
    typeof request?.amount === 'number' &&
    findPerson(request.fromUserId) !== undefined &&
    findPerson(request.toUserId) !== undefined
  );
}
