import type { TransactionDto } from '@shared/contracts';
import { useEffect, useEffectEvent, useRef } from 'react';

/** Reports transfers that arrive after the user's history was first seen, oldest first. */
export function useReceivedMoney(
  userId: string,
  transactions: TransactionDto[] | undefined,
  onReceived: (transaction: TransactionDto) => void,
) {
  const seen = useRef<{ userId: string; ids: Set<string> }>(undefined);
  const report = useEffectEvent(onReceived);

  useEffect(() => {
    if (!transactions) return;
    const known = seen.current?.userId === userId ? seen.current.ids : undefined;
    seen.current = { userId, ids: new Set(transactions.map((transaction) => transaction.id)) };
    if (!known) return;
    transactions
      .filter((transaction) => transaction.type === 'received' && !known.has(transaction.id))
      .reverse()
      .forEach((transaction) => report(transaction));
  }, [userId, transactions]);
}
