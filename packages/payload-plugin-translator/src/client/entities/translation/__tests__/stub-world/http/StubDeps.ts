import type { StubWorld } from "../model/index.js";

export type StubDeps = {
  world: StubWorld;
  managed: ReadonlySet<string>;
  managedGlobals: ReadonlySet<string>;
};
