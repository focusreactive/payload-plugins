"use client";

import { ChevronDownIcon } from "../../lib/assets/icons/ChevronDownIcon";
import Button from "../Button/index";
import { MoreMenu } from "../MoreMenu/index";
import type { SplitButtonProps } from "./SplitButton.types";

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
