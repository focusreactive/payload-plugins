import type { DatabaseAdapterObj, Payload, SanitizedConfig } from "payload";

import { registry } from "./registry";

export const failBoot = (config: SanitizedConfig, error: Error): never => {
  registry.failedBoots.set(config, error);
  throw error;
};

export const assertNotFailed = (config: SanitizedConfig | undefined) => {
  const failure = config && registry.failedBoots.get(config);
  if (failure) {
    throw failure;
  }
};

export const assertBooted = (config: SanitizedConfig, user: string) => {
  assertNotFailed(config);
  if (!registry.applied.has(config)) {
    throw new Error(`[guard] ${user} needs a config passed through withAccessPolicy()`);
  }
};

// Payload calls db.init on every init, also when it skips onInit (a retry after a failed init, or disableOnInit).
export const checkBeforeInit = <D extends DatabaseAdapterObj>(
  db: D,
  check: (payload: Payload) => void
): D => ({
  ...db,
  init: (args) => {
    check(args.payload);
    return db.init(args);
  },
});
