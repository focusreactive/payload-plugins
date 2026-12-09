import { describe, expect, it, vi } from "vitest";
import type { Config, Payload } from "payload";

import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot } from "./bootWith.js";

const moduleNamed = (name: string): TranslationModule => ({
  name,
  rights: { read: () => true },
  setup: (ctx) =>
    ctx.addRoute({
      method: "get",
      path: "/export",
      right: { module: name, right: "read" },
      handler: async () => Response.json({}),
    }),
});

const payloadWith = (slugs: string[]) => {
  const logger = { error: vi.fn(), warn: vi.fn() };
  const payload = {
    collections: Object.fromEntries(slugs.map((slug) => [slug, {}])),
    logger,
  } as unknown as Payload;
  const ours = (): string[] =>
    logger.error.mock.calls
      .map(([message]) => message)
      .filter((message) => typeof message === "string");
  return { payload, logger: { ...logger, ours } };
};

const init = async (config: Config, payload: Payload): Promise<void> => {
  await config.onInit?.(payload);
};

describe("a clash only onInit can see", () => {
  it("cuts off the clashing routes, logs once per segment, and does not throw", async () => {
    const config = await boot();
    const { payload, logger } = payloadWith(["posts", "translator"]);

    await expect(init(config, payload)).resolves.toBeUndefined();

    expect(logger.ours()).toHaveLength(1);
    const message = String(logger.ours()[0]);
    expect(message).toContain("translator");
    expect(message).toContain("basePath");
    expect(message).toMatch(/rename the collection/u);
    expect(message).toMatch(/rename the module/u);
  });

  it("reads a module under the default basePath by basePath, so its own name is no clash", async () => {
    const config = await boot({ modules: [moduleNamed("audit")] });
    const { payload, logger } = payloadWith(["posts", "audit"]);

    await init(config, payload);

    expect(logger.ours()).toEqual([]);
  });

  it("finds a module cut off under an empty basePath, and Payload's own collections", async () => {
    const config = await boot({ basePath: "", modules: [moduleNamed("audit")] });
    const { payload, logger } = payloadWith(["posts", "audit", "payload-preferences"]);

    await init(config, payload);

    expect(logger.ours()).toHaveLength(1);
    expect(String(logger.ours()[0])).toContain('"audit"');
  });

  it("keeps a record per plugin call", async () => {
    const first = await boot();
    const second = await boot();
    const clashing = payloadWith(["posts", "translator"]);

    await init(first, clashing.payload);
    await init(second, payloadWith(["posts"]).payload);

    expect(clashing.logger.ours()).toHaveLength(1);
  });

  it("composes with an onInit that was already there", async () => {
    const earlier = vi.fn();
    const config = await boot({ host: { onInit: earlier } });

    await init(config, payloadWith(["posts"]).payload);

    expect(earlier).toHaveBeenCalledTimes(1);
  });
});
