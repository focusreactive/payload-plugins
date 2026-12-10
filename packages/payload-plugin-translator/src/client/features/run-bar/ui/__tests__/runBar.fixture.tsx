import type { ReactNode } from "react";
import { vi } from "vitest";

import type { Abilities } from "../../../../../types/wire/TranslateKitConfig.js";
import { TranslateKitConfigProvider } from "../../../../shared/config/index.js";
import type { RunCommands } from "../RunCommands.types.js";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

export const AT = "2026-11-01T09:00:00.000Z";

const EVERY_ABILITY: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
};

export const commandsDouble = (over: Partial<RunCommands> = {}): RunCommands => {
  return {
    pending: null,
    error: null,
    start: vi.fn(),
    rebuild: vi.fn(),
    runNow: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    ...over,
  };
};

export const labelOf = (locale: string): string => locale.toUpperCase();

export const underConfig = (children: ReactNode, abilities: Abilities = EVERY_ABILITY) => {
  return (
    <TranslateKitConfigProvider
      config={{
        basePath: "/translator",
        maxDocumentsPerRequest: 500,
        abilities,
        rights: { translate: true, manageJobs: true },
        collections: {},
        globals: {},
      }}
    >
      {children}
    </TranslateKitConfigProvider>
  );
};
