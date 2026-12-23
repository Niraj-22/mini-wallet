import { getPerson } from '../../lib/people';
import { Avatar } from '../../ui/Avatar';
import styles from './Toasts.module.css';
import type { ToastMessage } from './useToasts';

/** The live region stays mounted, because screen readers only announce changes inside an existing one. */
export function Toasts({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div role="status" className={styles.toasts}>
      {toasts.map((toast) => (
        <div key={toast.id} className={styles.toast}>
          <Avatar person={getPerson(toast.personId)} />
          <p>{toast.text}</p>
        </div>
      ))}
    </div>
  );
}
