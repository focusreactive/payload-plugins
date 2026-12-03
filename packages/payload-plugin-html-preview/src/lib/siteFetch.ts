import { safeFetch } from "@focus-reactive/payload-plugin-guard";

import { SITE_TIMEOUT_MS } from "./constants.js";

const isRedirect = (status: number) => status >= 300 && status < 400;

// Null when the site is not one of `siteOrigins`, did not answer, or answered with a redirect.
export const siteFetch = async (
  siteOrigins: readonly string[],
  url: string,
  init: RequestInit = {}
): Promise<Response | null> => {
  const target = new URL(url);
  if (!siteOrigins.includes(target.origin)) {
    return null;
  }
  const response = await safeFetch(target, {
    ...init,
    allowedHosts: [target.hostname],
    privateHosts: {
      hosts: [target.hostname],
      reason:
        "the origin is one the project listed in siteOrigins (checked above), often a local or internal render service",
    },
    timeoutMs: SITE_TIMEOUT_MS,
  }).catch(() => null);
  return response && !isRedirect(response.status) ? response : null;
};

export const checkSiteOrigins = (siteOrigins: unknown): readonly string[] => {
  const valid =
    Array.isArray(siteOrigins) &&
    siteOrigins.length > 0 &&
    siteOrigins.every((origin) => {
      try {
        const url = new URL(origin);
        return (url.protocol === "http:" || url.protocol === "https:") && url.origin === origin;
      } catch {
        return false;
      }
    });
  if (!valid) {
    throw new TypeError(
      '[html-preview] siteOrigins must list the origins `site` points at, like ["https://my-site.com"]'
    );
  }
  return siteOrigins as string[];
};
