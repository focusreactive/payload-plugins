import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest } from "payload";

import { DEPLOY_ID } from "../lib/constants.js";
import { type NetlifyClient, netlifyClient, type NetlifySite } from "../lib/netlify.js";
import type { NetlifyDeployOptions, SiteArgs, SiteTarget } from "../types.js";

export type TargetInput = { collection: CollectionSlug | null; id: string | null };
export type DeployInput = TargetInput & { deployId: string };

export type ToolArgs<I> = Pick<PanelHandlerArgs<I>, "input" | "caller" | "req" | "system">;

export type Context = {
  req: PayloadRequest;
  api: NetlifyClient;
  site: NetlifySite;
  target: SiteTarget & Omit<SiteArgs, "req">;
};

const fieldsOf = (raw: unknown) =>
  (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

const idOf = (id: unknown) => {
  if (Number.isSafeInteger(id)) {
    return String(id);
  }
  if (typeof id === "string" && id.length > 0 && id.length <= 64) {
    return id;
  }
  throw new GuardError(400, "id is required with collection");
};

export const parseTarget =
  (slug: (input: unknown) => unknown) =>
  (raw: unknown): TargetInput => {
    const { collection, id } = fieldsOf(raw);
    if (collection === undefined && id === undefined) {
      return { collection: null, id: null };
    }
    return { collection: slug(collection) as CollectionSlug, id: idOf(id) };
  };

export const parseDeploy =
  (slug: (input: unknown) => unknown) =>
  (raw: unknown): DeployInput => {
    const { deploy, deployId = deploy } = fieldsOf(raw);
    if (typeof deployId !== "string" || !DEPLOY_ID.test(deployId)) {
      throw new GuardError(400, "deployId is not a Netlify deploy id");
    }
    return { ...parseTarget(slug)(raw), deployId };
  };

// The site comes from the configuration and a document the caller may read, never from the request.
export const openSite = async (
  options: NetlifyDeployOptions,
  { input, caller, req }: ToolArgs<TargetInput>
): Promise<Context> => {
  if (!options.token) {
    throw new GuardError(500, "The Netlify token is not configured");
  }
  const { collection, id } = input;
  if (collection && id) {
    await caller.findByID({ collection, id, depth: 0 });
  }
  const target =
    typeof options.site === "string"
      ? { site: options.site }
      : await options.site({ req, collection, id });
  if (!target) {
    throw new GuardError(404, "There is no Netlify site for this document");
  }
  const api = netlifyClient(options.token, req.payload.logger);
  const site = await api.site(target.site);
  return { req, api, site, target: { ...target, collection, id } };
};

// A deploy named in a request must belong to the site the document resolved to.
export const deployOf = async ({ api, site }: Context, deployId: string) => {
  const deploy = await api.deploy(deployId).catch(() => null);
  if (!deploy || deploy.site_id !== site.id) {
    throw new GuardError(404, "No such deploy on this site");
  }
  return deploy;
};

export const siteUrl = (site: NetlifySite) =>
  site.ssl_url ?? site.url ?? `https://${site.name}.netlify.app`;

export const notify = async (
  hook: NetlifyDeployOptions["onBuild"],
  { req, site }: Context,
  deployId: string
) => {
  try {
    await hook?.({ req, site: { id: site.id, name: site.name, url: siteUrl(site) }, deployId });
  } catch (error) {
    req.payload.logger.error({ err: error, msg: "netlify-deploy hook failed" });
  }
};
