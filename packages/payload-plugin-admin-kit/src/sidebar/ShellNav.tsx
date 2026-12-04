"use client";

import { useNav } from "@payloadcms/ui";
import { type ReactNode, useSyncExternalStore } from "react";

import "./Shell.css";

const WIDE = "(min-width: 1024px)";

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

const isWide = () => window.matchMedia(WIDE).matches;

const unknownOnServer = () => null;

export const ShellNav = ({ children }: { children?: ReactNode }) => {
  const { hydrated, navOpen, navRef, shouldAnimate } = useNav();
  const wide = useSyncExternalStore(subscribe, isWide, unknownOnServer);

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
    <aside className={className} inert={wide === false && !navOpen ? true : undefined}>
      <div className="nav__scroll" ref={navRef}>
        {children}
      </div>
    </aside>
  );
};
