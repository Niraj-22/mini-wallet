import type { TransactionDto } from '@shared/contracts';

const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

export interface HistoryRow {
  transaction: TransactionDto;
  time: string;
  /** Set on the first row of each day. */
  day: string | undefined;
}

export function groupByDay(transactions: TransactionDto[], now: Date): HistoryRow[] {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const relative = new Map([
    [dayFormat.format(yesterday), 'Yesterday'],
    [dayFormat.format(now), 'Today'],
  ]);

  let previous: string | undefined;
  return transactions.map((transaction) => {
    const createdAt = new Date(transaction.createdAt);
    const date = dayFormat.format(createdAt);
    const day = date === previous ? undefined : (relative.get(date) ?? date);
    previous = date;
    return { transaction, time: timeFormat.format(createdAt), day };
  });
}
