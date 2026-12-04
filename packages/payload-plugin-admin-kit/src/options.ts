import type { SanitizedConfig } from "payload";

import type { AdminKitOptions } from "./types.js";

export const kitOptions = (config: Pick<SanitizedConfig, "custom"> | undefined): AdminKitOptions =>
  (config?.custom?.adminKit as AdminKitOptions | undefined) ?? {};
