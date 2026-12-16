import type { ReactNode } from "react";

export function Tooltip({ children, show }: { children: ReactNode; show?: boolean }) {
  return (
    <aside role="tooltip" className={show ? "tooltip tooltip--show" : "tooltip"}>
      {children}
    </aside>
  );
}
