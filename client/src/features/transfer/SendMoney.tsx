import { useRef, type FormEvent } from 'react';
import { formatRupees } from '../../lib/money';
import type { Person } from '../../lib/people';
import { Button } from '../../ui/Button';
import { AmountField } from './AmountField';
import { ReceiverPicker } from './ReceiverPicker';
import styles from './SendMoney.module.css';
import { UnconfirmedNotice } from './UnconfirmedNotice';
import { useSendForm } from './useSendForm';
import type { TransferControls } from './useTransfer';

interface SendMoneyProps {
  sender: Person;
  balance: number | undefined;
  transfer: TransferControls;
}

export function SendMoney({ sender, balance, transfer }: SendMoneyProps) {
  const form = useSendForm(sender.id, balance, transfer);
  const element = useRef<HTMLFormElement>(null);
  const unconfirmed = transfer.attempt && (!transfer.sending || transfer.retrying) ? transfer.attempt : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = form.submit();
    if (problem) element.current?.querySelector<HTMLInputElement>(`input[name="${problem.field}"]`)?.focus();
  }

  const problemWith = (field: 'receiver' | 'amount') =>
    form.problem?.field === field ? form.problem.message : undefined;

  return (
    <form ref={element} className={styles.form} aria-labelledby="send-title" noValidate onSubmit={handleSubmit}>
      <h2 id="send-title">Send money</h2>
      {unconfirmed && (
        <UnconfirmedNotice request={unconfirmed.request} retrying={transfer.sending} onRetry={form.retry} />
      )}
      <fieldset className={styles.fields} disabled={form.locked}>
        <ReceiverPicker
          senderId={sender.id}
          value={form.receiverId}
          error={problemWith('receiver')}
          onChange={form.chooseReceiver}
        />
        <AmountField value={form.amountText} error={problemWith('amount')} onChange={form.typeAmount} />
      </fieldset>
      <Button
        type="submit"
        aria-disabled={form.locked}
        // The second click of a double click is not a second request to send.
        onClick={(event) => event.detail > 1 && event.preventDefault()}
      >
        {transfer.sending && !unconfirmed
          ? 'Sending…'
          : form.amount === undefined
            ? 'Send money'
            : `Send ${formatRupees(form.amount)}`}
      </Button>
    </form>
  );
}
