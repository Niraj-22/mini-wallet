import type { TransferDto, TransferRequestDto } from '@shared/contracts';
import { useRef, useState } from 'react';
import { postTransfer, type TransferAttempt } from '../../api/client';
import { createIdempotencyKey } from './idempotencyKey';
import { savedAttempt } from './savedAttempt';

interface TransferState {
  /** The payment without a definite answer yet, if any. */
  attempt?: TransferAttempt;
  sending: boolean;
  /** Whether an earlier try of this attempt went unanswered. */
  retrying?: boolean;
  /** The server's reason for turning down the last payment. */
  rejection?: string;
}

interface UseTransferOptions {
  /** An attempt left over from before a reload. */
  restored: TransferAttempt | undefined;
  onSent: (transfer: TransferDto) => void;
  onRejected: () => void;
}

export function useTransfer({ restored, onSent, onRejected }: UseTransferOptions) {
  const [state, setState] = useState<TransferState>({ attempt: restored, sending: false });
  // Refs change synchronously, unlike state, so two submits in one tick cannot both pass.
  const unsettled = useRef(restored);
  const inFlight = useRef(false);

  async function deliver(attempt: TransferAttempt, retrying = false): Promise<boolean> {
    inFlight.current = true;
    unsettled.current = attempt;
    savedAttempt.save(attempt);
    setState({ attempt, sending: true, retrying });

    const outcome = await postTransfer(attempt);
    inFlight.current = false;
    if (outcome.kind === 'unconfirmed') {
      setState({ attempt, sending: false });
      return false;
    }

    unsettled.current = undefined;
    savedAttempt.clear();
    if (outcome.kind === 'rejected') {
      setState({ sending: false, rejection: outcome.message });
      onRejected();
      return false;
    }
    setState({ sending: false });
    onSent(outcome.transfer);
    return true;
  }

  return {
    ...state,
    /** Resolves to whether the money was definitely sent. */
    send: async (request: TransferRequestDto) =>
      unsettled.current ? false : deliver({ key: createIdempotencyKey(), request }),
    retry: async () => (unsettled.current && !inFlight.current ? deliver(unsettled.current, true) : false),
    clearRejection: () => setState((current) => (current.rejection ? { sending: false } : current)),
  };
}

export type TransferControls = ReturnType<typeof useTransfer>;
