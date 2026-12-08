import type { ComponentProps, ReactNode } from "react";

import type { DisabledReason, ReasonedButton } from "../ReasonedButton/index.js";

type Common = Omit<
  ComponentProps<typeof ReasonedButton>,
  "children" | "aria-label" | "$size" | "$isIconButton" | "$isLoading" | "$startContent" | "reason"
> & {
  size: "sm" | "md";
  reason: DisabledReason;
};

type Worded = Common & {
  iconOnly?: false;
  children: ReactNode;
  "aria-label"?: string;
};

type IconOnly = Common & {
  iconOnly: true;
  adornment?: ReactNode;
  "aria-label": string;
};

export type TranslateButtonProps = Worded | IconOnly;
