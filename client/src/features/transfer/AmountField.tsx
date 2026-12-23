import { FieldError } from '../../ui/FieldError';
import styles from './AmountField.module.css';

interface AmountFieldProps {
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

export function AmountField({ value, error, onChange }: AmountFieldProps) {
  return (
    <div>
      <label htmlFor="amount" className={styles.label}>
        Amount
      </label>
      <div className={styles.box} data-invalid={error !== undefined}>
        <span aria-hidden="true">₹</span>
        <input
          id="amount"
          name="amount"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          aria-invalid={error !== undefined}
          aria-describedby={error && 'amount-error'}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      <FieldError id="amount-error" message={error} />
    </div>
  );
}
