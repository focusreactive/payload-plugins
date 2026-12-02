import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { isRunning } from "../lib/status.js";
import type { NetlifyDeployOptions } from "../types.js";
import { forgetBuild } from "./records.js";
import { deployOf, type DeployInput, openSite } from "./target.js";

// Throws the build away: a running one is cancelled, a finished preview is deleted from Netlify,
// so nobody is offered it again. What is live is never touched.
export const discard =
  (options: NetlifyDeployOptions) => async (args: PanelHandlerArgs<DeployInput>) => {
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
