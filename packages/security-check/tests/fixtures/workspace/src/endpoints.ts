import type { CollectionConfig, Config, Endpoint } from "payload";

declare const config: Config;
declare const guardEndpoint: Endpoint;

export const collection: CollectionConfig = {
  slug: "notes",
  fields: [],
  endpoints: [{ method: "get", path: "/raw", handler: () => Response.json({}) }],
};

export const typed: Endpoint = { method: "post", path: "/typed", handler: () => Response.json({}) };

export const pushed = () => {
  config.endpoints?.push({ method: "get", path: "/pushed", handler: () => Response.json({}) });
};

export const fromGuard: Config = { ...config, endpoints: [guardEndpoint] };

export const allowed: Config = {
  ...config,
  endpoints: [
    // security-allow raw-endpoint: a fixture standing in for a reviewed health check
    { method: "get", path: "/health", handler: () => Response.json({ ok: true }) },
  ],
};

// security-allow raw-endpoint: x
export const rejected: Endpoint = {
  method: "get",
  path: "/rejected",
  handler: () => Response.json({}),
};
