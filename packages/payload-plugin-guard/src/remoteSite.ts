import { APIError, Forbidden, NotFound } from "payload";
import { stringify } from "qs-esm";

import { type PrivateHosts, safeFetch } from "./safeFetch";
import { assertAccepted, type Options, type Site, siteOf, type SiteRead } from "./site";

interface RemoteRead {
  method: SiteRead;
  slug: string;
  status: number;
  durationMs: number;
}

interface RemoteSiteOptions {
  serverURL: string;
  apiRoute?: string;
  collection: string;
  apiKey: string;
  timeoutMs?: number;
  privateHosts?: PrivateHosts;
  onRead?: (read: RemoteRead) => void;
}

const LOCALES = ["locale", "fallbackLocale"];

const READS: Record<
  SiteRead,
  { target: readonly string[]; path: (options: Options) => unknown[]; params: readonly string[] }
> = {
  find: {
    target: ["collection"],
    path: ({ collection }) => [collection],
    params: [
      "where",
      "depth",
      "limit",
      "page",
      "sort",
      "select",
      "populate",
      "joins",
      "pagination",
      ...LOCALES,
    ],
  },
  findByID: {
    target: ["collection", "id"],
    path: ({ collection, id }) => [collection, id],
    params: ["depth", "select", "populate", "joins", ...LOCALES],
  },
  count: {
    target: ["collection"],
    path: ({ collection }) => [collection, "count"],
    params: ["where", "locale"],
  },
  findGlobal: {
    target: ["slug"],
    path: ({ slug }) => ["globals", slug],
    params: ["depth", "select", "populate", ...LOCALES],
  },
};

const hasNoOwnKeys = (value: unknown) =>
  typeof value === "object" && value !== null && Reflect.ownKeys(value).length === 0;

const VALUES_WITHOUT_EFFECT = new Map<string, (value: unknown) => boolean>([
  ["user", (value) => value === undefined || value === null],
  ["draft", (value) => value === undefined || value === false],
  ["context", (value) => value === undefined || hasNoOwnKeys(value)],
]);

const queryOf = (method: SiteRead, options: Options) => {
  assertAccepted("remoteSite()", options);
  const { target, params } = READS[method];
  const sent: Options = {};
  for (const [key, value] of Object.entries(options)) {
    if (params.includes(key)) {
      sent[key] = value;
    } else if (!(target.includes(key) || VALUES_WITHOUT_EFFECT.get(key)?.(value))) {
      throw new TypeError(`[guard] remoteSite() cannot send "${key}" over HTTP`);
    }
  }
  // qs drops empty arrays and turns null into "", so `where` goes as JSON, which Payload's REST parses as is.
  // REST splits a sort string at commas and the Local API does not, so sort goes as an array.
  return stringify(
    {
      ...sent,
      sort: sent.sort === undefined ? undefined : [sent.sort].flat(),
      where: JSON.stringify(sent.where),
    },
    { addQueryPrefix: true }
  );
};

const errorOf = (status: number, body: unknown) => {
  if (status === 403) {
    return new Forbidden();
  }
  if (status === 404) {
    return new NotFound();
  }
  const message = (body as { errors?: { message?: unknown }[] } | undefined)?.errors?.[0]?.message;
  return new APIError(
    typeof message === "string"
      ? message
      : `[guard] remoteSite() read failed with status ${status}`,
    status
  );
};

const originOf = (serverURL: string) => {
  const url = URL.canParse(serverURL) ? new URL(serverURL) : undefined;
  if (
    !(
      url &&
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.href === `${url.origin}/`
    )
  ) {
    throw new TypeError(
      "[guard] remoteSite() serverURL must be the http or https origin of the Payload deployment"
    );
  }
  return url;
};

const authorizationOf = (collection: string, apiKey: string) => {
  if (!apiKey?.trim()) {
    throw new TypeError("[guard] remoteSite() needs an apiKey");
  }
  if (!collection?.trim()) {
    throw new TypeError("[guard] remoteSite() needs the slug of the collection the key belongs to");
  }
  try {
    return new Headers({ authorization: `${collection} API-Key ${apiKey}` });
  } catch {
    // The header error quotes the value, which holds the key.
    throw new TypeError(
      "[guard] remoteSite() collection and apiKey must be valid in an HTTP header"
    );
  }
};

export const remoteSite = ({
  serverURL,
  apiRoute = "/api",
  collection,
  apiKey,
  timeoutMs,
  privateHosts,
  onRead,
}: RemoteSiteOptions): Site => {
  const headers = authorizationOf(collection, apiKey);
  const origin = originOf(serverURL);
  const allowedHosts = [origin.hostname];

  const report = async (read: RemoteRead) => {
    try {
      await onRead?.(read);
    } catch {
      // A listener that fails must not fail the read it heard.
    }
  };

  const request = async (method: SiteRead, slug: string, url: string) => {
    const started = performance.now();
    let status = 0;
    try {
      const response = await safeFetch(url, { allowedHosts, privateHosts, timeoutMs, headers });
      ({ status } = response);
      if (response.ok) {
        return (await response.json()) as unknown;
      }
      throw errorOf(status, await response.json().catch(() => undefined));
    } finally {
      void report({ method, slug, status, durationMs: performance.now() - started });
    }
  };

  return siteOf((method) => (options) => {
    const query = queryOf(method, options);
    const path = READS[method]
      .path(options)
      .map((segment) => encodeURIComponent(String(segment)))
      .join("/");
    const slug = String(method === "findGlobal" ? options.slug : options.collection);
    return request(method, slug, `${origin.origin}${apiRoute}/${path}${query}`);
  });
};
