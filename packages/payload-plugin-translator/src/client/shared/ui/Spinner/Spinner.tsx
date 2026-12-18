import styles from "./styles.module.scss";

export function Spinner() {
  return <span className={styles.spinner} aria-hidden="true" />;
}
