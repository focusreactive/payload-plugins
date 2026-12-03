import type { PayloadRequest } from "payload";

import { descriptorsOf } from "./descriptor";
import { type Channel, principalOf } from "./principal";
import { registry } from "./registry";

export interface CapabilityCheck {
  plugin: string;
  capability: string;
  channels?: readonly Exclude<Channel, "none">[];
}

export const holdsCapability = async (
  req: PayloadRequest,
  { plugin, capability, channels = ["session"] }: CapabilityCheck
): Promise<boolean> => {
  const { config } = req.payload;
  if (!registry.applied.has(config)) {
    throw new Error("[guard] holdsCapability() needs a config passed through withAccessPolicy()");
  }
  const gate = descriptorsOf(config).find((descriptor) => descriptor.name === plugin)?.access[
    capability
  ];
  if (!gate) {
    throw new TypeError(`[guard] the plugin "${plugin}" has no capability "${capability}"`);
  }
  const principal = await principalOf(req);
  if (principal.kind !== "panel" || !(channels as readonly Channel[]).includes(principal.channel)) {
    return false;
  }
  return (await gate({ req })) === true;
};
