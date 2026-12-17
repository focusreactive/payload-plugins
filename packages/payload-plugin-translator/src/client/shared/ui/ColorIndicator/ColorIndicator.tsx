import classNames from "classnames";

import styles from "./styles.module.scss";

type ColorIndicatorProps = {
  $color: "red" | "blue" | "ring" | "amber";
  $animated?: boolean;
  title?: string;
  className?: string;
};

export default function ColorIndicator({
  $color,
  $animated,
  title,
  className,
}: ColorIndicatorProps) {
  return (
    <div
      aria-hidden="true"
      title={title}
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
