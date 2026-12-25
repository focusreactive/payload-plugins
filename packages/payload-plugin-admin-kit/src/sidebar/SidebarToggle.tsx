"use client";

import { PanelLeft } from "lucide-react";

import { useKitText } from "../ui/KitText";
import { useCollapse } from "./ShellNav";

export const SidebarToggle = () => {
  const { collapsed, toggle } = useCollapse();
  const text = useKitText();
  const label = text(collapsed ? "navExpand" : "navCollapse");

  return (
    <button
      aria-expanded={!collapsed}
      aria-label={label}
      className="admin-kit-shell-nav__toggle"
      onClick={toggle}
      title={label}
      type="button"
    >
      <PanelLeft aria-hidden="true" size={16} />
    </button>
  );
};
