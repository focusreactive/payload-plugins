import { createLocalReq, executeAuthStrategies } from "payload";
import { cache } from "react";

import type { PanelCollaborators } from "./PanelCollaborators.types.js";

/**
 * React's `cache()` keeps one Map per server render, so each admin request gets its own.
 */
export const livePanel: PanelCollaborators = {
  scope: cache(() => new Map<unknown, unknown>()),
  authenticate: executeAuthStrategies,
  buildRequest: createLocalReq,
};
