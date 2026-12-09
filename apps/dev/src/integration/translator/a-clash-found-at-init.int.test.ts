import { Writable } from "node:stream";

import { handleEndpoints } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";

const logged: string[] = [];
const destination = new Writable({
  write(chunk: Buffer, _encoding, done) {
    logged.push(chunk.toString());
    done();
  },
});

type RouteCutOffRead = { routes(): readonly { method: string; path: string }[] };

let app: TestPayload;

beforeAll(async () => {
  app = await bootTestPayload({
    laterPlugins: [
      (config) => ({
        ...config,
        collections: [
          ...(config.collections ?? []),
          { slug: "translator", fields: [{ name: "label", type: "text" }] },
        ],
      }),
    ],
    logger: { options: { level: "error" }, destination },
  });
});

afterAll(async () => {
  await app?.cleanup();
});

const ask = async (path: string) =>
  await handleEndpoints({
    config: app.payload.config,
    request: new Request(`http://localhost/api${path}`),
  });

describe("a collection named like the default basePath, added by a later plugin", () => {
  it("boots, and the first and the second request answer the same", async () => {
    const first = await ask("/translator/list-state/docs");
    const second = await ask("/translator/list-state/docs");

    expect(first.status).toBeLessThan(500);
    expect(second.status).toBe(first.status);
  });

  it("logs one error naming basePath and the collection", () => {
    const ours = logged.filter((line) => line.includes("basePath"));

    expect(ours).toHaveLength(1);
    expect(ours[0]).toContain("translator");
    expect(ours[0]).toContain("rename the collection");
  });

  it("hands the admin the cut-off routes, so their controls are hidden from the first page", () => {
    const providers = app.payload.config.admin.components?.providers ?? [];
    const cacheProvider = providers.find(
      (entry) => typeof entry === "object" && entry.path?.endsWith("CacheProvider.server")
    );
    const { routeCutOff } = (cacheProvider as { serverProps: { routeCutOff: RouteCutOffRead } })
      .serverProps;

    expect(routeCutOff.routes()).toContainEqual({ method: "post", path: "/translator/enqueue" });
  });
});
