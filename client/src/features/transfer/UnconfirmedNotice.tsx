import type { TransferRequestDto } from '@shared/contracts';
import { useEffect, useRef } from 'react';
import { formatRupees } from '../../lib/money';
import { getPerson } from '../../lib/people';
import { Button } from '../../ui/Button';
import styles from './UnconfirmedNotice.module.css';

interface UnconfirmedNoticeProps {
  request: TransferRequestDto;
  retrying: boolean;
  onRetry: () => void;
}

export function UnconfirmedNotice({ request, retrying, onRetry }: UnconfirmedNoticeProps) {
  const button = useRef<HTMLButtonElement>(null);

  // Retrying is the only way forward, so take keyboard users straight to it.
  useEffect(() => button.current?.focus(), []);

  return (
    <div className={styles.notice}>
      <div role="alert">
        <p className={styles.title}>
          We couldn't confirm your {formatRupees(request.amount)} to {getPerson(request.toUserId).name}
        </p>
        <p>The money may already have been sent. Retrying is safe: it can't be sent twice.</p>
      </div>
      <Button ref={button} type="button" aria-disabled={retrying} onClick={onRetry}>
        {retrying ? 'Checking…' : 'Retry transfer'}
      </Button>
    </div>
  );
}
