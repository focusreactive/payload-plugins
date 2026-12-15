import classNames from "classnames";
import { type ComponentPropsWithRef, forwardRef } from "react";

import { ChevronRightIcon } from "../../lib/assets/icons/ChevronRightIcon";
import { CloseIcon } from "../../lib/assets/icons/CloseIcon";
import { MoreIcon } from "../../lib/assets/icons/MoreIcon";

import styles from "./styles.module.scss";

const ICONS = { aside: ChevronRightIcon, close: CloseIcon, more: MoreIcon } as const;

type IconButtonProps = Omit<
  ComponentPropsWithRef<"button">,
  "disabled" | "aria-label" | "children"
> & {
  icon: keyof typeof ICONS;
  "aria-label": string;
};

const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, className, ...props },
  ref
) {
  const Icon = ICONS[icon];
  return (
    <button type="button" {...props} ref={ref} className={classNames(styles.iconButton, className)}>
      <Icon />
    </button>
  );
});

export default IconButton;
