import classNames from "classnames";

import styles from "./styles.module.scss";

type ColorIndicatorProps = {
  $color: "red" | "blue" | "ring" | "amber";
  $animated?: boolean;
  className?: string;
};

export default function ColorIndicator({ $color, $animated, className }: ColorIndicatorProps) {
  return (
    <div
      aria-hidden="true"
      className={classNames(
        styles.indicator,
        styles[`${$color}-indicator`],
        {
          [styles.animated]: $animated,
        },
        className
      )}
    />
  );
}
