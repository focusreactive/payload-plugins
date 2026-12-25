import "./theme.css";
import "./views.css";

import type { ReactNode } from "react";

export type TokensStyleProps = { css: string; children?: ReactNode };

export const TokensStyle = ({ css, children }: TokensStyleProps) => (
  <>
    <style>{css}</style>
    {children}
  </>
);
