import { GuardError } from "@focus-reactive/payload-plugin-guard";

import { isRunning } from "../lib/status";
import type { NetlifyDeployOptions } from "../types";
import { forgetBuild } from "./records";
import { deployOf, type DeployInput, openSite, type ToolArgs } from "./target";

// A finished preview is deleted from Netlify, not only forgotten, so nobody is offered it again.
export const discard = (options: NetlifyDeployOptions) => async (args: ToolArgs<DeployInput>) => {
  const context = await openSite(options, args);
  const deploy = await deployOf(context, args.input.deployId);
  if (deploy.id === context.site.published_deploy?.id || deploy.published_at) {
    throw new GuardError(409, "A published deploy cannot be discarded");
  }
  if (isRunning(deploy)) {
    await context.api.cancel(deploy.id);
  } else {
    await context.api.remove(context.site.id, deploy.id);
    await forgetBuild(args.system, deploy.id);
  }
  return { ok: true };
};
