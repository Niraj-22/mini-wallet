import type { TransactionDto, UserDto } from '@shared/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchTransactions, fetchUsers } from '../api/client';
import { createRefresher, type Refresher } from './refresher';
import { useChangeSignal } from './useChangeSignal';

interface Snapshot {
  userId: string;
  users: UserDto[];
  transactions: TransactionDto[];
}

export type Connection = 'connecting' | 'live' | 'reconnecting';

export interface LiveWallet {
  /** Undefined until the first load succeeds. */
  users: UserDto[] | undefined;
  /** Undefined until they have loaded for the current user. */
  transactions: TransactionDto[] | undefined;
  /** Whether the latest load failed. */
  failed: boolean;
  connection: Connection;
  refreshNow: () => void;
}

/** Balances and the user's history, kept up to date. */
export function useLiveWallet(userId: string): LiveWallet {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [failed, setFailed] = useState(false);
  const refresher = useRef<Refresher>(undefined);

  useEffect(() => {
    const current = createRefresher({
      load: async (signal): Promise<Snapshot> => {
        const [users, transactions] = await Promise.all([fetchUsers(signal), fetchTransactions(userId, signal)]);
        return { userId, users, transactions };
      },
      onData: (data) => {
        setSnapshot(data);
        setFailed(false);
      },
      onError: () => setFailed(true),
    });
    refresher.current = current;
    setFailed(false);
    current.request();
    return () => current.dispose();
  }, [userId]);

  const stream = useChangeSignal({
    onChange: () => refresher.current?.request(),
    onTick: (streamOpen) => {
      if (!streamOpen || failed) refresher.current?.poll();
    },
  });

  const refreshNow = useCallback(() => {
    setFailed(false);
    refresher.current?.requestNow();
  }, []);

  return {
    users: snapshot?.users,
    transactions: snapshot?.userId === userId ? snapshot.transactions : undefined,
    failed,
    connection: describeConnection(stream, failed),
    refreshNow,
  };
}

function describeConnection(stream: 'connecting' | 'open' | 'lost', failed: boolean): Connection {
  if (failed || stream === 'lost') return 'reconnecting';
  return stream === 'open' ? 'live' : 'connecting';
}
