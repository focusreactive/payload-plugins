import { GuardError } from "@focus-reactive/payload-plugin-guard";

import { BUILD_TITLE } from "../lib/constants.js";
import { isRunning } from "../lib/status.js";
import type { NetlifyDeployOptions } from "../types.js";
import { acquireLock, recordBuild, releaseLock } from "./records.js";
import { type Context, notify, openSite, type TargetInput, type ToolArgs } from "./target.js";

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
  (options: NetlifyDeployOptions) =>
  async (args: ToolArgs<TargetInput> & { startedBy: number | string }) => {
    const context = await openSite(options, args);
    const { api, site } = context;
    const { system, startedBy } = args;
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
    await recordBuild(system, deployId, startedBy);
    await notify(options.onBuild, context, deployId);
    return { deployId };
  };
