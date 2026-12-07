import type { ReactNode } from "react";

import styles from "./styles.module.scss";

type SplitButtonProps = {
  tone: "light" | "filled";
  main: ReactNode;
  menu: ReactNode;
};

export function SplitButton({ tone, main, menu }: SplitButtonProps) {
  return (
    <span className={`${styles.split} ${styles[tone]}`}>
      {main}
      {menu}
    </span>
  );
}
