import { sandboxHeaders } from "@focus-reactive/payload-plugin-guard";

import { MAX_ASSET_BYTES } from "./constants.js";
import { siteFetch } from "./siteFetch.js";

const PASSED_HEADERS = ["content-type", "cache-control", "etag", "last-modified"];

const isDocument = (contentType: string | null) =>
  /^(?:text\/html|application\/xhtml\+xml)\b/iu.test(contentType ?? "");

const capBytes = (body: ReadableStream<Uint8Array>) => {
  let received = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > MAX_ASSET_BYTES) {
          controller.error(new RangeError("The file is larger than the asset limit"));
          return;
        }
        controller.enqueue(chunk);
      },
    })
  );
};

// The frame's origin is opaque, so fonts need the CORS header; the sandbox keeps a file opened on its own from running.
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
  if (isDocument(res.headers.get("content-type"))) {
    await res.body?.cancel();
    return new Response(null, { status: 415, headers });
  }
  for (const name of PASSED_HEADERS) {
    const value = res.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(res.body && capBytes(res.body), { status: res.status, headers });
};
