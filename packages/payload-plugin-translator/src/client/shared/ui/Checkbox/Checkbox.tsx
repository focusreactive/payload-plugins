import type { ComponentPropsWithRef } from "react";
import { forwardRef } from "react";

import styles from "./styles.module.scss";

type CheckboxProps = Omit<ComponentPropsWithRef<"input">, "type"> & {
  hasError?: boolean;
  mixed?: boolean;
};

const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { className = "", hasError, mixed = false, ...props },
  ref
) {
  return (
    <input
      ref={(node) => {
        if (node) node.indeterminate = mixed;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      type="checkbox"
      className={`${styles.checkbox} ${hasError ? styles["checkbox--error"] : ""} ${className}`}
      {...props}
    />
  );
});

export default Checkbox;
