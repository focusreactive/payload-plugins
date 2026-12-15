import type { ComponentProps, ReactNode } from "react";

import type { MoreMenu } from "../MoreMenu/index";

export type SplitButtonProps = {
  main: ReactNode;
  menu: Omit<ComponentProps<typeof MoreMenu>, "trigger">;
};
