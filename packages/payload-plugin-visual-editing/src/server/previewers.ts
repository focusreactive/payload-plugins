import type { Payload, TypedUser } from "payload";

import { holdsCapability } from "@focus-reactive/payload-plugin-guard";
import { createLocalReq } from "payload";

import { PLUGIN_NAME } from "./guarded.js";

export const mayPreview = async (payload: Payload, user: TypedUser | null): Promise<boolean> =>
  user !== null &&
  (await holdsCapability(await createLocalReq({ user }, payload), {
    capability: "preview",
    plugin: PLUGIN_NAME,
  }));
