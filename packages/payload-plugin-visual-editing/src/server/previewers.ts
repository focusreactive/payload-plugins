import { type Payload, type TypedUser, createLocalReq } from "payload";

import { holdsCapability } from "@focus-reactive/payload-plugin-guard";

import { PLUGIN_NAME } from "./guarded.js";

export const mayPreview = async (payload: Payload, user: TypedUser | null): Promise<boolean> =>
  user !== null &&
  (await holdsCapability(await createLocalReq({ user }, payload), {
    capability: "preview",
    plugin: PLUGIN_NAME,
  }));
