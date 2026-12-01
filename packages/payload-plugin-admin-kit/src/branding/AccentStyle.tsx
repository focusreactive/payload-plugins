import "./accent.css";

import type { ReactNode } from "react";

import type { AccentColors } from "./accent.js";

export type AccentStyleProps = {
  light: AccentColors;
  dark: AccentColors;
  children?: ReactNode;
};

const declarations = ({ accent, fg, hover }: AccentColors): string =>
  `--admin-kit-accent:${accent};--admin-kit-accent-fg:${fg};--admin-kit-accent-hover:${hover};`;

export const accentCss = ({ light, dark }: Pick<AccentStyleProps, "light" | "dark">): string =>
  `html[data-theme=light]{${declarations(light)}}html[data-theme=dark]{${declarations(dark)}}`;

export const AccentStyle = ({ light, dark, children }: AccentStyleProps) => (
  <>
    <style>{accentCss({ light, dark })}</style>
    {children}
  </>
);
