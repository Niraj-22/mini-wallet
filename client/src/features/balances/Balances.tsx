import type { UserDto } from '@shared/contracts';
import type { CSSProperties } from 'react';
import { formatRupees, sumRupees } from '../../lib/money';
import { PEOPLE } from '../../lib/people';
import { Skeleton } from '../../ui/Skeleton';
import styles from './Balances.module.css';
import { layOutPot } from './potLayout';

interface BalancesProps {
  users: UserDto[] | undefined;
  actingUserId: string;
}

/** The whole pot as one bar, split by who holds it. On phones, one row per person. */
export function Balances({ users, actingUserId }: BalancesProps) {
  return (
    <section aria-label="Balances" aria-busy={!users} className={styles.balances}>
      {users ? <Pot users={users} actingUserId={actingUserId} /> : <PotSkeleton />}
    </section>
  );
}

function Pot({ users, actingUserId }: { users: UserDto[]; actingUserId: string }) {
  const holders = PEOPLE.map((person) => ({
    ...person,
    balance: users.find((user) => user.id === person.id)?.balance ?? 0,
  }));
  const segments = layOutPot(holders.map((holder) => holder.balance));

  return (
    <>
      <p className={styles.total}>
        <strong>{formatRupees(sumRupees(holders.map((holder) => holder.balance)))}</strong> shared by four people
      </p>
      <ul className={styles.pot}>
        {holders.map((holder, i) => {
          const { share, calloutAt } = segments[i]!;
          const style = { '--person': holder.colour, '--share': share, '--callout': calloutAt } as CSSProperties;
          return (
            <li
              key={holder.id}
              className={styles.segment}
              data-acting={holder.id === actingUserId}
              data-callout={calloutAt !== undefined}
              style={style}
            >
              <span className={styles.fill} aria-hidden="true" />
              <span className={styles.label}>
                <span className={styles.name}>{holder.name}</span>{' '}
                <span className={styles.amount}>{formatRupees(holder.balance)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function PotSkeleton() {
  return (
    <>
      <p className={styles.total}>Loading balances</p>
      <div className={styles.pot} aria-hidden="true">
        {PEOPLE.map((person) => (
          <div key={person.id} className={styles.placeholder}>
            <Skeleton width="4rem" />
            <Skeleton width="6.5rem" />
          </div>
        ))}
      </div>
    </>
  );
}
