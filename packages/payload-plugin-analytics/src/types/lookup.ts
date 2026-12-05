import type { Caller } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

export interface Lookup {
  req: PayloadRequest;
  caller: Pick<Caller, "find">;
}
