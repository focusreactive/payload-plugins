"use client";

import { ChevronDownIcon } from "../../lib/assets/icons/ChevronDownIcon.js";
import Button from "../Button/index.js";
import { MoreMenu } from "../MoreMenu/index.js";
import type { SplitButtonProps } from "./SplitButton.types.js";

import styles from "./styles.module.scss";

export function SplitButton({ main, menu }: SplitButtonProps) {
  return (
    <div className={styles.split}>
      {main}
      <MoreMenu
        {...menu}
        trigger={
          <Button type="button" $variant="filled" $isIconButton className={styles.arrow}>
            <ChevronDownIcon />
          </Button>
        }
      />
    </div>
  );
}
