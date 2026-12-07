"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { CacheClientProviderFactory } from "../../shared/providers/CacheClientProvider/index.js";
import { TranslateKitConfigProvider } from "../config/index.js";

const queryClient = new CacheClientProviderFactory().create("client");

export function CacheProvider({ children }: PropsWithChildren) {
  return (
    <TranslateKitConfigProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </TranslateKitConfigProvider>
  );
}

export default CacheProvider;
