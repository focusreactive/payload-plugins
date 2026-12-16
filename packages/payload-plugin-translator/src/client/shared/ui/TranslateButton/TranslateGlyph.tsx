import { LanguageTranslateIcon } from "../../lib/assets/icons/LanguageTranslateIcon";

import styles from "./styles.module.scss";

export function TranslateGlyph() {
  return (
    <span className={styles.mark} aria-hidden="true">
      <LanguageTranslateIcon />
    </span>
  );
}
