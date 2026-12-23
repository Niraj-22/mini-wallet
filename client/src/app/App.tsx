import { useEffect, useState, type CSSProperties } from 'react';
import { Balances } from '../features/balances/Balances';
import { Transactions } from '../features/history/Transactions';
import { Toasts } from '../features/notifications/Toasts';
import { useReceivedMoney } from '../features/notifications/useReceivedMoney';
import { useToasts } from '../features/notifications/useToasts';
import { savedAttempt } from '../features/transfer/savedAttempt';
import { SendMoney } from '../features/transfer/SendMoney';
import { useTransfer } from '../features/transfer/useTransfer';
import { formatRupees } from '../lib/money';
import { getPerson } from '../lib/people';
import { useLiveWallet } from '../live/useLiveWallet';
import { LoadError } from '../ui/LoadError';
import styles from './App.module.css';
import { Header } from './Header';
import { useActingUser } from './useActingUser';

export function App() {
  const [restored] = useState(savedAttempt.load);
  const [person, setPersonId] = useActingUser(restored?.request.fromUserId);
  const wallet = useLiveWallet(person.id);
  const { toasts, show } = useToasts();

  const transfer = useTransfer({
    restored,
    onSent: ({ toUserId, amount }) => {
      show(toUserId, `Sent ${formatRupees(amount)} to ${getPerson(toUserId).name}`);
      wallet.refreshNow();
    },
    onRejected: wallet.refreshNow,
  });

  useReceivedMoney(person.id, wallet.transactions, ({ fromUserId, amount }) =>
    show(fromUserId, `${getPerson(fromUserId).name} sent you ${formatRupees(amount)}`),
  );

  useEffect(() => {
    document.title = `${person.name}'s wallet`;
  }, [person]);

  const locked = transfer.attempt !== undefined;
  const balance = wallet.users?.find((user) => user.id === person.id)?.balance;
  const unavailable = wallet.failed && !wallet.users;

  return (
    <div style={{ '--acting': person.colour } as CSSProperties}>
      <Header
        person={person}
        balance={balance}
        failed={wallet.failed}
        connection={wallet.connection}
        locked={locked}
        onChangePerson={setPersonId}
      />
      <main>
        {!unavailable && <Balances users={wallet.users} actingUserId={person.id} />}
        <div className={styles.columns}>
          {(!unavailable || locked) && (
            <SendMoney key={person.id} sender={person} balance={balance} transfer={transfer} />
          )}
          {unavailable ? (
            <LoadError what="the wallet" onRetry={wallet.refreshNow} />
          ) : (
            <Transactions
              person={person}
              transactions={wallet.transactions}
              failed={wallet.failed}
              onRetry={wallet.refreshNow}
            />
          )}
        </div>
      </main>
      <Toasts toasts={toasts} />
    </div>
  );
}
