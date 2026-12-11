import { CheckIcon } from "../../../shared/lib/assets/icons/CheckIcon.js";

import styles from "./styles.module.scss";

export function SelectedMark() {
  return (
    <span className={styles.selected}>
      <CheckIcon />
      Selected
    </span>
  );
}
