import type { createLocalReq, executeAuthStrategies } from "payload";

export type PerRequestMemory = () => Map<unknown, unknown>;

export type PanelCollaborators = {
  readonly scope: PerRequestMemory;
  readonly authenticate: typeof executeAuthStrategies;
  readonly buildRequest: typeof createLocalReq;
};
