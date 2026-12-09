import { remoteSite, site } from "@focus-reactive/payload-plugin-guard";
import configPromise from "@payload-config";
import { getPayload } from "payload";
import type { Payload } from "payload";
import { cache } from "react";

import { getServerSideURL } from "@/lib/utils/getURL";

/**
 * The single entry point for obtaining a Payload Local API client in
 * app-layer code (route handlers, server components, sitemap, etc.).
 *
 * Memoized per render via `react.cache` so repeated DAL calls within one
 * request share the same Payload instance. Never call `getPayload` directly
 * outside this module — go through the DAL.
 */
export const getPayloadClient = cache(
  async (): Promise<Payload> => getPayload({ config: configPromise })
);

type Site = ReturnType<typeof site>;
type ReadOptions = Record<string, unknown> & {
  context?: { visualEditing?: boolean };
  draft?: boolean;
  user?: unknown;
};
type Read = (options: ReadOptions) => Promise<unknown>;

const READS = ["find", "findByID", "findByIDOrNull", "count", "findGlobal"] as const;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

const getLocalSite = cache(async () => site(await getPayloadClient()));

const createRemoteSite = () => {
  const serverURL = new URL(process.env.CMS_SERVER_URL || getServerSideURL()).origin;
  const { hostname } = new URL(serverURL);
  return remoteSite({
    apiKey: process.env.SITE_CLIENT_API_KEY ?? "",
    collection: "site-clients",
    onRead: ({ durationMs, method, slug, status }) => {
      console.info(`[site-read] ${method} ${slug} ${status} ${Math.round(durationMs)}ms`);
    },
    serverURL,
    ...(LOOPBACK_HOSTS.has(hostname) && {
      privateHosts: {
        hosts: [hostname],
        reason: "Local development and tests: the CMS runs on this machine",
      },
    }),
  });
};

// An editor's preview reads drafts as the signed-in user, which only the Local API can do; every other read of the site goes over HTTP.
const readsOverHttp = (remote: Site): Site =>
  Object.fromEntries(
    READS.map((method) => [
      method,
      async (options: ReadOptions) => {
        const { visualEditing, ...context } = options.context ?? {};
        return options.user || options.draft || visualEditing
          ? ((await getLocalSite())[method] as Read)(options)
          : (remote[method] as Read)({ ...options, context });
      },
    ])
  ) as unknown as Site;

let siteOverHttp: Site | undefined;

export const getSite = async (): Promise<Site> => {
  if (process.env.APP_CONTOUR !== "website" && process.env.SITE_READS_OVER_HTTP !== "true") {
    return await getLocalSite();
  }
  siteOverHttp ??= readsOverHttp(createRemoteSite());
  return siteOverHttp;
};
