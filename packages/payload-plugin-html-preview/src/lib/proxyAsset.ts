import { sandboxHeaders } from "@focus-reactive/payload-plugin-guard";

import { siteFetch } from "./siteFetch.js";

const PASSED_HEADERS = ["content-type", "cache-control", "etag", "last-modified"];

// One of the page's css, js, font or image files, fetched from the site. The frame's origin is
// opaque, so fonts need the CORS header; the sandbox keeps a file opened on its own from running.
export const proxyAsset = async (
  siteOrigins: readonly string[],
  origin: string,
  path: string[],
  search: string
) => {
  const res = await siteFetch(
    siteOrigins,
    `${origin}/${path.map(encodeURIComponent).join("/")}${search}`
  );
  const headers = new Headers(sandboxHeaders());
  if (!res) {
    return new Response(null, { status: 502, headers });
  }
  for (const name of PASSED_HEADERS) {
    const value = res.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(res.body, { status: res.status, headers });
};
