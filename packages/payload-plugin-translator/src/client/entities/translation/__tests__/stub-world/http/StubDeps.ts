import type { StubWorld } from "../model/index";

export type StubDeps = {
  world: StubWorld;
  managed: ReadonlySet<string>;
  managedGlobals: ReadonlySet<string>;
};
