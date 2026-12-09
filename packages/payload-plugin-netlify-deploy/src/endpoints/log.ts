import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import type { DeployLog, NetlifyDeployOptions } from "../types.js";
import { deployOf, type DeployInput, openSite, type ToolArgs } from "./target.js";

export const readLog =
  (options: NetlifyDeployOptions) =>
  async (args: ToolArgs<DeployInput>): Promise<DeployLog> => {
    const context = await openSite(options, args);
    const deploy = await deployOf(context, args.input.deployId);
    const { lines, done } = await context.api.log(context.site.id, deploy.id);
    return { lines, done };
  };

export const log =
  (options: NetlifyDeployOptions) =>
  async (args: PanelHandlerArgs<DeployInput>): Promise<Response> =>
    Response.json(await readLog(options)(args), { headers: { "Cache-Control": "no-store" } });
