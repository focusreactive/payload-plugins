"use client";

import { useNav, usePreferences } from "@payloadcms/ui";
import { PREFERENCE_KEYS } from "payload/shared";
import { createContext, type ReactNode, use, useState, useSyncExternalStore } from "react";

import "./Shell.css";

const WIDE = "(min-width: 1024px)";

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

const isWide = () => window.matchMedia(WIDE).matches;

const unknownOnServer = () => null;

const CollapseContext = createContext<{ collapsed: boolean; toggle?: () => void }>({
  collapsed: false,
});

export const useCollapse = () => use(CollapseContext);

// The nav remounts on every page, and a cached page still carries the preference from before the last toggle.
let lastChoice: boolean | undefined;

export const ShellNav = ({
  startCollapsed = false,
  children,
}: {
  startCollapsed?: boolean;
  children?: ReactNode;
}) => {
  const { hydrated, navOpen, navRef, shouldAnimate } = useNav();
  const { setPreference } = usePreferences();
  const wide = useSyncExternalStore(subscribe, isWide, unknownOnServer);
  const [prefersCollapsed, setPrefersCollapsed] = useState(() => lastChoice ?? startCollapsed);
  const collapsed = prefersCollapsed && wide !== false;

  const toggle = () => {
    lastChoice = !prefersCollapsed;
    setPrefersCollapsed(!prefersCollapsed);
    void setPreference(PREFERENCE_KEYS.NAV, { open: prefersCollapsed }, true);
  };

  const className = [
    "nav",
    "admin-kit-shell-nav",
    (navOpen || wide) && "nav--nav-open",
    shouldAnimate && "nav--nav-animate",
    hydrated && "nav--nav-hydrated",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <CollapseContext value={{ collapsed, toggle }}>
      <aside
        className={className}
        data-collapsed={collapsed ? "" : undefined}
        inert={wide === false && !navOpen ? true : undefined}
      >
        <div className="nav__scroll" ref={navRef}>
          {children}
        </div>
      </aside>
    </CollapseContext>
  );
};
