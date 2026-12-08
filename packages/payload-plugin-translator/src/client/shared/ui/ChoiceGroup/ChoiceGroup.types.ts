import type { ReactNode } from "react";

export type Choice<T extends string> = { value: T; label: string };

export type ChoiceGroupProps<T extends string> = {
  legend: string;
  name: string;
  choices: readonly Choice<T>[];
  chosen: T | undefined;
  disabled: boolean;
  onChange: (value: T) => void;
  consequence?: string;
  children?: ReactNode;
};
