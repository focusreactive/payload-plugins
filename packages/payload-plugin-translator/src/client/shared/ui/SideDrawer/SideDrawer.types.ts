import type { ReactNode, RefObject } from "react";

type Common = {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
};

type Modal = { variant?: "modal" };

type Modeless = {
  variant: "side";
  tucked: boolean;
  onTuck: () => void;
  onRestore: () => void;
  restoreLabel: string;
  toggle: RefObject<HTMLElement | null>;
};

export type SideDrawerProps = Common & (Modal | Modeless);
