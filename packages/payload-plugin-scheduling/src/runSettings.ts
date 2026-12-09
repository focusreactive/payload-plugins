import type { Config, Payload, SanitizedConfig } from "payload";

import { PLUGIN_NAME } from "./constants";

export interface RunSettings {
  secret: string;
  queue: string;
  cacheLifetimeSeconds: number;
  nextDue: (payload: Payload) => Promise<string | null>;
}

export const withRunSettings = (config: Config, settings: RunSettings): Config => ({
  ...config,
  custom: { ...config.custom, [PLUGIN_NAME]: settings },
});

export const runSettingsOf = (config: SanitizedConfig): RunSettings | undefined =>
  config.custom?.[PLUGIN_NAME] as RunSettings | undefined;

export const assertCacheLifetime = (seconds: number) => {
  if (!Number.isInteger(seconds) || seconds <= 0) {
    throw new Error(
      `[${PLUGIN_NAME}] "cacheLifetimeSeconds" must be a positive whole number of seconds, got ${seconds}`
    );
  }
};
