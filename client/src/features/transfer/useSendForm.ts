import { useState } from 'react';
import { checkAmount } from './amount';
import type { TransferControls } from './useTransfer';

export interface FormProblem {
  field: 'receiver' | 'amount';
  message: string;
}

/** What has been typed into the form, and what is wrong with it. */
export function useSendForm(senderId: string, balance: number | undefined, transfer: TransferControls) {
  const [receiverId, setReceiverId] = useState(transfer.attempt?.request.toUserId ?? '');
  const [amountText, setAmountText] = useState(transfer.attempt?.request.amount.toString() ?? '');
  const [submitted, setSubmitted] = useState(false);

  const locked = transfer.attempt !== undefined;
  const amount = checkAmount(amountText, balance);

  function findProblem(onSubmit: boolean): FormProblem | undefined {
    if (locked) return undefined;
    if (onSubmit && !receiverId) return { field: 'receiver', message: 'Choose who to send money to' };
    if (!amount.ok && (onSubmit || amount.showWhileTyping)) return { field: 'amount', message: amount.message };
    return transfer.rejection ? { field: 'amount', message: transfer.rejection } : undefined;
  }

  function edit(change: () => void) {
    change();
    setSubmitted(false);
    transfer.clearRejection();
  }

  /** Returns the problem that stopped the form from being sent, if any. */
  function submit(): FormProblem | undefined {
    if (locked) return undefined;
    const problem = findProblem(true);
    if (!amount.ok || problem?.field === 'receiver') {
      setSubmitted(true);
      return problem;
    }
    void deliver(transfer.send({ fromUserId: senderId, toUserId: receiverId, amount: amount.amount }));
    return undefined;
  }

  async function deliver(result: Promise<boolean>) {
    setSubmitted(false);
    if (await result) setAmountText('');
  }

  return {
    receiverId,
    amountText,
    amount: amount.ok ? amount.amount : undefined,
    locked,
    problem: findProblem(submitted),
    chooseReceiver: (id: string) => edit(() => setReceiverId(id)),
    typeAmount: (text: string) => edit(() => setAmountText(text)),
    submit,
    retry: () => void deliver(transfer.retry()),
  };
}
