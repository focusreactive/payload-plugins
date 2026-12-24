"use client";

import {
  LiveRichText,
  type LiveRichTextIdentity,
} from "@focus-reactive/payload-plugin-visual-editing/client";
import type { ReactNode } from "react";

import type { RichTextRenderOptions } from "./Body";
import { renderUnsavedRichText } from "./renderUnsavedRichText";

type LiveBodyProps = LiveRichTextIdentity & {
  children: ReactNode;
  options: RichTextRenderOptions;
};

export const LiveBody = ({ children, options, ...identity }: LiveBodyProps) => (
  <LiveRichText
    {...identity}
    action={async (request) => {
      const rendered = await renderUnsavedRichText({ options, request });
      return rendered.ok ? rendered.data : null;
    }}
  >
    {children}
  </LiveRichText>
);
