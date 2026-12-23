import { useState } from 'react';
import { formatRupees } from '../lib/money';
import { PEOPLE, type Person } from '../lib/people';
import type { Connection } from '../live/useLiveWallet';
import { Skeleton } from '../ui/Skeleton';
import styles from './Header.module.css';

interface HeaderProps {
  person: Person;
  balance: number | undefined;
  failed: boolean;
  connection: Connection;
  locked: boolean;
  onChangePerson: (id: string) => void;
}

const CONNECTION_TEXT: Record<Connection, string> = {
  connecting: 'Connecting',
  live: 'Live',
  reconnecting: 'Reconnecting',
};

export function Header({ person, balance, failed, connection, locked, onChangePerson }: HeaderProps) {
  return (
    <header className={styles.header}>
      <h1 className="visually-hidden">{person.name}'s wallet</h1>
      <div className={styles.bar}>
        <label className={styles.acting}>
          Acting as
          <select value={person.id} disabled={locked} onChange={(event) => onChangePerson(event.target.value)}>
            {PEOPLE.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.connection} data-connection={connection}>
          {CONNECTION_TEXT[connection]}
        </p>
      </div>
      {(balance !== undefined || !failed) && (
        <div className={styles.balance}>
          <p className={styles.figure}>
            {balance === undefined ? (
              <Skeleton width="5em" height="0.8em" />
            ) : (
              <ChangingFigure key={person.id} text={formatRupees(balance)} />
            )}
          </p>
          <p>{failed ? 'available when last updated' : 'available to send'}</p>
        </div>
      )}
    </header>
  );
}

/** Animates when the figure changes, but not when it first appears. */
function ChangingFigure({ text }: { text: string }) {
  const [initial] = useState(text);
  return (
    <span key={text} className={text === initial ? undefined : styles.changed}>
      {text}
    </span>
  );
}
