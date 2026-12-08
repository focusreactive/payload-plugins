import { useContext } from "react";

import { DrawerOverlayContext } from "./DrawerOverlayContext.js";

export function useDrawerOverlay(): HTMLElement | null {
  const slot = useContext(DrawerOverlayContext);
  if (slot === undefined) throw new Error("useDrawerOverlay is called outside a SideDrawer.");
  return slot;
}
