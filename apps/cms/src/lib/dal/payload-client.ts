import { remoteSite, safeFetch, site } from "@focus-reactive/payload-plugin-guard";
import configPromise from "@payload-config";
import { getPayload } from "payload";
import type { Payload } from "payload";
import { cache } from "react";

import { loopbackHostOf } from "@/lib/utils/loopbackHost";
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

const getLocalSite = cache(async () => site(await getPayloadClient()));

const SITE_CLIENTS = "site-clients";
const CMS_ON_THIS_MACHINE = "Local development and tests: the CMS runs on this machine";

const cmsOrigin = () => new URL(process.env.CMS_SERVER_URL || getServerSideURL()).origin;

export const siteReadsOverHttp = () =>
  process.env.APP_CONTOUR === "website" || process.env.SITE_READS_OVER_HTTP === "true";

const createRemoteSite = () => {
  const serverURL = cmsOrigin();
  return remoteSite({
    apiKey: process.env.SITE_CLIENT_API_KEY ?? "",
    collection: SITE_CLIENTS,
    onRead: ({ durationMs, method, slug, status }) => {
      console.info(`[site-read] ${method} ${slug} ${status} ${Math.round(durationMs)}ms`);
    },
    serverURL,
    ...loopbackHostOf(new URL(serverURL).hostname, CMS_ON_THIS_MACHINE),
  });
};

// For what the site needs from the CMS and Payload's REST cannot express, such as a vector search.
export const readFromCms = async <Result>(
  path: string,
  query: Record<string, string>
): Promise<Result> => {
  const url = new URL(path, cmsOrigin());
  url.search = new URLSearchParams(query).toString();
  const response = await safeFetch(url.href, {
    allowedHosts: [url.hostname],
    headers: { authorization: `${SITE_CLIENTS} API-Key ${process.env.SITE_CLIENT_API_KEY ?? ""}` },
    ...loopbackHostOf(url.hostname, CMS_ON_THIS_MACHINE),
  });
  if (!response.ok) {
    throw new Error(`the CMS answered ${response.status} to ${path}`);
  }
  return (await response.json()) as Result;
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
  if (!siteReadsOverHttp()) {
    return await getLocalSite();
  }
  siteOverHttp ??= readsOverHttp(createRemoteSite());
  return siteOverHttp;
};
