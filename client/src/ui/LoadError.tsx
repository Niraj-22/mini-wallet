import { Button } from './Button';
import styles from './LoadError.module.css';

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className={styles.error}>
      <p className={styles.title}>We couldn't load {what}</p>
      <p>Check your connection. We'll keep trying every few seconds.</p>
      <Button type="button" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
