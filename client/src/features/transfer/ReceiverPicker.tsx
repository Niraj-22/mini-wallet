import type { CSSProperties } from 'react';
import { PEOPLE } from '../../lib/people';
import { Avatar } from '../../ui/Avatar';
import { FieldError } from '../../ui/FieldError';
import styles from './ReceiverPicker.module.css';

interface ReceiverPickerProps {
  senderId: string;
  value: string;
  error: string | undefined;
  onChange: (id: string) => void;
}

export function ReceiverPicker({ senderId, value, error, onChange }: ReceiverPickerProps) {
  return (
    <div role="radiogroup" aria-labelledby="receiver-label" aria-describedby={error && 'receiver-error'}>
      <span id="receiver-label" className={styles.label}>
        To
      </span>
      <div className={styles.options}>
        {PEOPLE.filter((person) => person.id !== senderId).map((person) => (
          <label key={person.id} className={styles.option} style={{ '--person': person.colour } as CSSProperties}>
            <input
              type="radio"
              name="receiver"
              value={person.id}
              checked={value === person.id}
              onChange={() => onChange(person.id)}
            />
            <Avatar person={person} />
            {person.name}
          </label>
        ))}
      </div>
      <FieldError id="receiver-error" message={error} />
    </div>
  );
}
