"use client";

import type React from "react";
import { createContext, useContext } from "react";

const InPreviewContext = createContext(false);

export const PreviewLinks: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <InPreviewContext value>{children}</InPreviewContext>
);

export function usePrefetchOf<Prefetch>(prefetch: Prefetch): Prefetch | false {
  return useContext(InPreviewContext) ? false : prefetch;
}
