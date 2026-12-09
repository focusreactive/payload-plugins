import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { phaseOf, summarize } from "../lib/status.js";
import type { DeployStatus, NetlifyDeployOptions } from "../types.js";
import { recordsOf } from "./records.js";
import { openSite, siteUrl, type TargetInput, type ToolArgs } from "./target.js";

export const readStatus =
  (options: NetlifyDeployOptions) =>
  async (args: ToolArgs<TargetInput>): Promise<DeployStatus> => {
    const { req, api, site, target } = await openSite(options, args);
    const deploys = await api.deploys(site.id, 8);
    const phase = phaseOf(deploys[0], site);
    const records = await recordsOf(
      args,
      deploys.map((deploy) => deploy.id)
    );
    const publishedAt = site.published_deploy?.published_at ?? null;
    // What is live was read from Payload when its build started, not when it was published: a
    // save made while that build ran is not on the site, so it still counts as waiting.
    const liveBuildStartedAt =
      deploys.find((deploy) => deploy.id === site.published_deploy?.id)?.created_at ??
      site.published_deploy?.created_at ??
      publishedAt;
    const changes = options.changes
      ? await options.changes({
          req,
          collection: target.collection,
          id: target.id,
          since: liveBuildStartedAt ? new Date(liveBuildStartedAt) : null,
        })
      : [];
    return {
      site: {
        name: site.name,
        url: siteUrl(site),
        adminUrl: site.admin_url ?? null,
        locked: Boolean(site.published_deploy?.locked),
      },
      note: target.note ?? null,
      lastPublishedAt: publishedAt,
      phase,
      current:
        phase === "idle" || !deploys[0] ? null : summarize(deploys[0], site, records[0] ?? null),
      recent: deploys
        .slice(0, 5)
        .map((deploy, index) => summarize(deploy, site, records[index] ?? null)),
      changes,
    };
  };

export const status =
  (options: NetlifyDeployOptions) =>
  async (args: PanelHandlerArgs<TargetInput>): Promise<Response> =>
    Response.json(await readStatus(options)(args), { headers: { "Cache-Control": "no-store" } });
