import type { SanitizedConfig } from "payload";

import type { AdminKitOptions } from "./types";

export const kitOptions = (config: Pick<SanitizedConfig, "custom"> | undefined): AdminKitOptions =>
  (config?.custom?.adminKit as AdminKitOptions | undefined) ?? {};

export const hasQueue = (options: AdminKitOptions, collection: string): boolean =>
  Object.values(options.queues ?? {}).some((queue) => queue.collection === collection);
