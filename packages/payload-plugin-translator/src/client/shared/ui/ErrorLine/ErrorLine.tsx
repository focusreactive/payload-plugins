import styles from "./styles.module.scss";

type ErrorLineProps = {
  error: Error | null;
  className?: string;
};

export function ErrorLine({ error, className }: ErrorLineProps) {
  if (!error) return null;
  return (
    <p role="alert" className={className ? `${styles.error} ${className}` : styles.error}>
      {error.message}
    </p>
  );
}
