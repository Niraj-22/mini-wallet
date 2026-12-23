import type { TransactionDto } from '@shared/contracts';
import { formatRupees } from '../../lib/money';
import { getPerson, type Person } from '../../lib/people';
import { Avatar } from '../../ui/Avatar';
import { LoadError } from '../../ui/LoadError';
import { Skeleton } from '../../ui/Skeleton';
import { groupByDay, type HistoryRow } from './groupByDay';
import styles from './Transactions.module.css';

interface TransactionsProps {
  person: Person;
  transactions: TransactionDto[] | undefined;
  failed: boolean;
  onRetry: () => void;
}

export function Transactions({ person, transactions, failed, onRetry }: TransactionsProps) {
  return (
    <section aria-labelledby="history-title" aria-busy={!transactions && !failed} className={styles.history}>
      <h2 id="history-title">Transactions</h2>
      {transactions ? (
        <History person={person} transactions={transactions} />
      ) : failed ? (
        <LoadError what={`${person.name}'s transactions`} onRetry={onRetry} />
      ) : (
        <HistorySkeleton />
      )}
    </section>
  );
}

function History({ person, transactions }: { person: Person; transactions: TransactionDto[] }) {
  if (transactions.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>No transfers yet</p>
        <p>
          Money {person.name} sends or receives is listed here. To make the first transfer, choose a person and an
          amount under Send money.
        </p>
      </div>
    );
  }
  return (
    <ul className={styles.list}>
      {groupByDay(transactions, new Date()).map((row) => (
        <TransactionRow key={row.transaction.id} row={row} />
      ))}
    </ul>
  );
}

function TransactionRow({ row: { transaction, time, day } }: { row: HistoryRow }) {
  const sent = transaction.type === 'sent';
  const other = getPerson(sent ? transaction.toUserId : transaction.fromUserId);
  return (
    <li>
      {day && <h3 className={styles.day}>{day}</h3>}
      <div className={styles.row}>
        <Avatar person={other} />
        <span className={styles.description}>{`${sent ? 'Sent to' : 'Received from'} ${other.name}`}</span>
        <time className={styles.time} dateTime={transaction.createdAt}>
          {time}
        </time>
        <span className={styles.amount} data-type={transaction.type}>
          {`${sent ? '−' : '+'}${formatRupees(transaction.amount)}`}
        </span>
      </div>
    </li>
  );
}

function HistorySkeleton() {
  return (
    <div className={styles.placeholders} aria-hidden="true">
      {[1, 2, 3, 4].map((row) => (
        <div key={row} className={styles.placeholder}>
          <Skeleton width="2.5rem" height="2.5rem" />
          <Skeleton width="9rem" />
          <Skeleton width="5rem" />
        </div>
      ))}
    </div>
  );
}
