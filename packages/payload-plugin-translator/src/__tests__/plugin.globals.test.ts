import type { Config, GlobalConfig, PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../core/domain/auto-translate/index.js";
import { TranslatorConfigError } from "../core/errors/index.js";
import { withAutoTranslate } from "../auto-translate-config.js";
import {
  boot,
  endpointsOf,
  find,
  posts,
} from "../server/modules/plugin-config/__tests__/bootWith.js";
import { CacheProviderExport } from "../client/app/cache/CacheProvider.export.js";

const header: GlobalConfig = {
  slug: "header",
  fields: [{ name: "title", type: "text", localized: true }],
};

const GLOBAL_ROUTES = [
  ["get", "/translator/global/:global_slug/document-state"],
  ["post", "/translator/global/:global_slug/run"],
  ["get", "/translator/global/:global_slug/document"],
  ["get", "/translator/global/:global_slug/stale"],
  ["post", "/translator/global/:global_slug/stale/dismiss"],
  ["post", "/translator/global/:global_slug/enqueue"],
  ["delete", "/translator/global/:global_slug/cancel"],
] as const;

const adminFactsOf = (config: Config) => {
  const providers = config.admin?.components?.providers ?? [];
  const [exported] = providers.filter((entry) => entry instanceof CacheProviderExport);
  return exported?.serverProps;
};

const asUser = (params: Record<string, string>, body: unknown): PayloadRequest => {
  return {
    headers: new Headers({ "content-type": "application/json" }),
    user: { id: 1, collection: "users" },
    payload: {
      config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
      collections: {},
      globals: { config: [] },
    },
    routeParams: params,
    searchParams: new URLSearchParams(),
    json: async () => body,
  } as unknown as PayloadRequest;
};

describe("the globals option", () => {
  it("leaves no global route and no global in the admin when it is omitted", async () => {
    const config = await boot();

    const registered = endpointsOf(config).map(({ method, path }) => `${method} ${path}`);
    expect(registered.some((route) => route.includes("/global/"))).toBe(false);
    expect(adminFactsOf(config)?.globals).toEqual({});
  });

  it("registers the seven global routes when a global is listed, and tells the admin about it", async () => {
    const config = await boot({
      globals: [header],
      provenance: true,
      host: { globals: [header] },
    });

    for (const [method, path] of GLOBAL_ROUTES) {
      expect(find(config, method, path), `${method} ${path}`).toBeDefined();
    }
    expect(Object.keys(adminFactsOf(config)?.globals ?? {})).toEqual(["header"]);
  });

  it("boots over a collection and a global of one slug", async () => {
    const sameSlug: GlobalConfig = { slug: "posts", fields: [] };

    const config = await boot({ globals: [sameSlug], host: { globals: [sameSlug] } });

    expect(Object.keys(adminFactsOf(config)?.collections ?? {})).toEqual(["posts"]);
    expect(Object.keys(adminFactsOf(config)?.globals ?? {})).toEqual(["posts"]);
  });
});

describe("a global in a world the plugin cannot serve", () => {
  it("unsupported world: stops the boot naming the global", async () => {
    const draftsPerLocale: GlobalConfig = {
      slug: "header",
      versions: { drafts: { localizeStatus: true } },
      fields: [{ name: "title", type: "text", localized: true }],
    };

    const error = await boot({
      globals: [draftsPerLocale],
      host: {
        globals: [draftsPerLocale],
        experimental: { localizeStatus: true } as Config["experimental"],
      },
    }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect((error as Error).message).toContain("header");
    expect((error as Error).message).toContain("global");
  });
});

describe("a global listed but not registered with Payload", () => {
  it("not registered: boots, leaves the admin without it and answers 404 on its routes", async () => {
    const config = await boot({ globals: [header], host: { globals: [] } });

    expect(adminFactsOf(config)?.globals).toEqual({});
    const state = find(config, "get", "/translator/global/:global_slug/document-state");
    const answered = await state?.handler(asUser({ global_slug: "header" }, undefined));
    expect(answered?.status).toBe(404);
  });
});

describe("a global that was not listed, while another is", () => {
  it.each(GLOBAL_ROUTES)("answers 404 on %s %s", async (method, path) => {
    const config = await boot({ globals: [header], provenance: true, host: { globals: [header] } });
    const body = path.endsWith("/dismiss") ? { target_lng: "de" } : { target_lng: ["de"] };

    const answered = await find(config, method, path)?.handler(
      asUser({ global_slug: "footer" }, body)
    );

    expect(answered?.status).toBe(404);
  });

  it("keeps the 400 of an unmanaged collection", async () => {
    const config = await boot({ globals: [header], provenance: true, host: { globals: [header] } });

    const answered = await find(
      config,
      "get",
      "/translator/document-state/:collection_slug/:collection_id"
    )?.handler(asUser({ collection_slug: "ghosts", collection_id: "1" }, undefined));

    expect(answered?.status).toBe(400);
  });
});

describe("auto-translate on a global, through the whole plugin", () => {
  const rule = { targets: ["de"] };
  const footer: GlobalConfig = { slug: "footer", fields: [] };

  const outOf = async (options: Parameters<typeof boot>[0]) => {
    const config = await boot(options);
    const globals = (config.globals ?? []) as (GlobalConfig & {
      hooks?: { afterChange?: unknown[] };
    })[];
    return (slug: string) => globals.find((one) => one.slug === slug);
  };

  it("hooks and stamps a global that is listed and wrapped", async () => {
    const wrapped = withAutoTranslate(header, rule);

    const out = await outOf({ globals: [wrapped], host: { globals: [wrapped] } });

    expect(out("header")?.hooks?.afterChange?.length).toBeGreaterThan(0);
    expect(out("header")?.custom?.[AUTO_TRANSLATE_CUSTOM_KEY]).toEqual({
      targets: ["de"],
      debounceMs: 0,
    });
  });

  it("gives a global that is wrapped but not listed neither", async () => {
    const wrapped = withAutoTranslate(footer, rule);

    const out = await outOf({ globals: [header], host: { globals: [header, wrapped] } });

    expect(out("footer")?.hooks?.afterChange).toBeUndefined();
    expect(out("footer")?.custom?.[AUTO_TRANSLATE_CUSTOM_KEY]).toEqual({ targets: ["de"] });
  });

  it("gives a global that is listed but not wrapped neither", async () => {
    const out = await outOf({ globals: [header], host: { globals: [header] } });

    expect(out("header")?.hooks?.afterChange?.length ?? 0).toBe(0);
    expect(out("header")?.custom?.[AUTO_TRANSLATE_CUSTOM_KEY]).toBeUndefined();
  });

  it("leaves a collection listed and wrapped as it was", async () => {
    const wrapped = withAutoTranslate(posts, rule);

    const config = await boot({
      collections: [wrapped],
      globals: [header],
      host: { collections: [wrapped], globals: [header] },
    });

    const collection = (config.collections ?? []).find(({ slug }) => slug === "posts");
    expect(collection?.hooks?.afterChange?.length).toBeGreaterThan(0);
    const global = (config.globals ?? []).find(({ slug }) => slug === "header");
    expect(global?.hooks?.afterChange?.length ?? 0).toBe(0);
  });
});
