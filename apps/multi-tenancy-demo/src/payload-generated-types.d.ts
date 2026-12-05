import type { Config } from "./payload-types";

// Only the app program includes this file, so a program that imports payload.config to build other configs keeps Payload's untyped slugs.
declare module "payload" {
  // oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- declaration merging needs an interface
  export interface GeneratedTypes extends Config {}
}
