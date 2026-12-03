import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { BUILD_TITLE } from "../lib/constants.js";
import { isRunning } from "../lib/status.js";
import type { NetlifyDeployOptions } from "../types.js";
import { acquireLock, recordBuild, releaseLock } from "./records.js";
import { type Context, notify, openSite, type TargetInput } from "./target.js";

// Netlify does not build a site whose builds are stopped, so they are allowed only while this build is queued.
const queueBuild = async ({ api, site }: Context) => {
  const stopped = Boolean(site.build_settings?.stop_builds);
  try {
    if (stopped) {
      await api.stopBuilds(site.id, false);
    }
    return (await api.build(site.id, BUILD_TITLE)).deploy_id;
  } finally {
    if (stopped) {
      await api.stopBuilds(site.id, true);
    }
  }
};

export const build =
  (options: NetlifyDeployOptions) => async (args: PanelHandlerArgs<TargetInput>) => {
    const context = await openSite(options, args);
    const { api, site } = context;
    const { system, principal } = args;
    // Netlify lists an accepted build only after a moment; the lock keeps a second click from starting another.
    const lock = await acquireLock(system, site.id);
    if (lock === null) {
      throw new GuardError(409, "A build of this site is being started");
    }
    let deployId: string;
    try {
      if ((await api.deploys(site.id, 5)).some(isRunning)) {
        throw new GuardError(409, "A build of this site is already running");
      }
      deployId = await queueBuild(context);
    } catch (error) {
      await releaseLock(system, lock);
      throw error;
    }
    await recordBuild(system, deployId, principal.user.id);
    await notify(options.onBuild, context, deployId);
    return { deployId };
  };
