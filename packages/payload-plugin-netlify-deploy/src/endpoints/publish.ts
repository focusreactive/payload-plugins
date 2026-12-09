import { GuardError } from "@focus-reactive/payload-plugin-guard";

import type { NetlifyDeployOptions } from "../types.js";
import { deployOf, type DeployInput, notify, openSite, type ToolArgs } from "./target.js";

export const publish = (options: NetlifyDeployOptions) => async (args: ToolArgs<DeployInput>) => {
  const context = await openSite(options, args);
  const deploy = await deployOf(context, args.input.deployId);
  if (deploy.state !== "ready") {
    throw new GuardError(409, "Only a finished build can be published");
  }
  await context.api.publish(context.site.id, deploy.id);
  await notify(options.onPublish, context, deploy.id);
  return { ok: true };
};
