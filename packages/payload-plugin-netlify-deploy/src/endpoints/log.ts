import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { LOG_MAX_LINES } from "../lib/constants.js";
import type { DeployLog, NetlifyDeployOptions } from "../types.js";
import { deployOf, type DeployInput, openSite } from "./target.js";

export const log =
  (options: NetlifyDeployOptions) =>
  async (args: PanelHandlerArgs<DeployInput>): Promise<Response> => {
    const context = await openSite(options, args);
    const deploy = await deployOf(context, args.input.deployId);
    const { lines, done } = await context.api.log(context.site.id, deploy.id);
    const body: DeployLog = { lines: lines.slice(-LOG_MAX_LINES), done };
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  };
