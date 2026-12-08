"use client";

import type { ChoiceGroupProps } from "./ChoiceGroup.types.js";

import styles from "./styles.module.scss";

export function ChoiceGroup<T extends string>({
  legend,
  name,
  choices,
  chosen,
  disabled,
  onChange,
  consequence,
  children,
}: ChoiceGroupProps<T>) {
  return (
    <div className={styles.group}>
      <div role="radiogroup" aria-label={legend} className={styles.choices}>
        {choices.map(({ value, label }) => (
          <label key={value} className={styles.choice}>
            <input
              type="radio"
              name={name}
              checked={chosen === value}
              disabled={disabled}
              onChange={() => onChange(value)}
            />
            {label}
          </label>
        ))}
      </div>
      {consequence !== undefined && <p className={styles.consequence}>{consequence}</p>}
      {children}
    </div>
  );
}
