import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SEO_THRESHOLDS } from "../../src/constants";
import { makeGenerateOnPublishHook } from "../../src/fields/onPublishHook";
import type { ExtractToolkit } from "../../src/types/config";
import { resolveThresholds } from "../../src/utils/config/resolveThresholds";

const generateForField = vi.hoisted(() => vi.fn());
vi.mock("../../src/server/generate/generateForField", () => ({
  generateForField: (...a: unknown[]) => generateForField(...a),
}));
const getPluginConfig = vi.hoisted(() => vi.fn());
const getResolvedThresholds = vi.hoisted(() => vi.fn());
vi.mock("../../src/config", () => ({
  getPluginConfig: () => getPluginConfig(),
  getResolvedThresholds: () => getResolvedThresholds(),
}));

const EDITOR = { id: 1, collection: "users" };
let mayGenerate: boolean;

function fakeReq(user: unknown = EDITOR) {
  return {
    context: {},
    locale: "en",
    user,
    payload: {
      config: { admin: { user: "users" } },
      collections: { users: { config: { access: {} } } },
      find: vi.fn(async () => ({ docs: [{ id: 1, url: "/a.jpg" }] })),
      logger: { error: vi.fn() },
    },
  };
}

function ctx(over: Record<string, unknown> = {}) {
  return {
    value: "",
    data: { _status: "published" },
    collection: { slug: "page" },
    req: fakeReq(),
    operation: "update",
    ...over,
  } as never;
}

function configure(
  extractor: unknown = vi.fn(async () => []),
  generation: object = { apiKey: "k" }
) {
  getPluginConfig.mockReturnValue({
    generation,
    collections: [{ slug: "page", serverExtractContent: extractor }],
    access: { generate: async () => mayGenerate },
  });
}

describe("makeGenerateOnPublishHook", () => {
  beforeEach(() => {
    getResolvedThresholds.mockReturnValue(DEFAULT_SEO_THRESHOLDS);
    generateForField.mockReset();
    mayGenerate = true;
  });

  const hook = makeGenerateOnPublishHook({ kind: "title", range: undefined });

  it("returns existing value untouched", async () => {
    configure(vi.fn());
    expect(await hook(ctx({ value: "Existing" }))).toBe("Existing");
    expect(generateForField).not.toHaveBeenCalled();
  });

  it("no-ops when not publishing", async () => {
    configure();
    expect(await hook(ctx({ data: { _status: "draft" } }))).toBe("");
    expect(generateForField).not.toHaveBeenCalled();
  });

  it("no-ops when generation disabled (no key)", async () => {
    configure(undefined, {});
    expect(await hook(ctx())).toBe("");
    expect(generateForField).not.toHaveBeenCalled();
  });

  it("does not take the key from the environment", async () => {
    configure(undefined, {});
    vi.stubEnv("OPENAI_API_KEY", "sk-from-env");
    expect(await hook(ctx())).toBe("");
    expect(generateForField).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("sends nothing when the document is saved without a user", async () => {
    const extractor = vi.fn(async () => []);
    configure(extractor);
    expect(await hook(ctx({ req: fakeReq(null) }))).toBe("");
    expect(extractor).not.toHaveBeenCalled();
    expect(generateForField).not.toHaveBeenCalled();
  });

  it("sends nothing for a user outside the admin user collection", async () => {
    configure();
    expect(await hook(ctx({ req: fakeReq({ id: 1, collection: "customers" }) }))).toBe("");
    expect(generateForField).not.toHaveBeenCalled();
  });

  it("sends nothing for a user without the capability to generate", async () => {
    configure();
    mayGenerate = false;
    expect(await hook(ctx())).toBe("");
    expect(generateForField).not.toHaveBeenCalled();
  });

  it("reads related documents with the rights of the user who publishes", async () => {
    const extractor = vi.fn(
      async (_values: unknown, _ctx: unknown, { resolveDocs }: ExtractToolkit) => {
        await resolveDocs([{ collection: "media", ids: [1] }]);
        return [];
      }
    );
    configure(extractor);
    generateForField.mockResolvedValueOnce("Generated Title");
    const args = ctx() as { req: ReturnType<typeof fakeReq> };
    await hook(args as never);
    expect(args.req.payload.find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "media", overrideAccess: false, user: EDITOR })
    );
  });

  it("generates when empty + publishing + configured", async () => {
    const extractor = vi.fn(async () => []);
    configure(extractor);
    generateForField.mockResolvedValueOnce("Generated Title");
    expect(await hook(ctx())).toBe("Generated Title");
    expect(extractor).toHaveBeenCalledTimes(1);
  });

  it("targets the configured thresholds when the field has no range", async () => {
    configure();
    getResolvedThresholds.mockReturnValue(resolveThresholds({ titleWidth: { max: 650 } }));
    generateForField.mockResolvedValueOnce("Generated Title");
    await hook(ctx());

    expect(generateForField).toHaveBeenLastCalledWith(
      expect.objectContaining({ range: { min: 400, max: 650, unit: "px" } })
    );
  });

  it("keeps the field's own range over the thresholds", async () => {
    configure();
    getResolvedThresholds.mockReturnValue(
      resolveThresholds({ metaDescriptionLength: { min: 100, max: 140 } })
    );
    generateForField.mockResolvedValueOnce("Generated description");
    await makeGenerateOnPublishHook({ kind: "description", range: { max: 150 } })(ctx());

    expect(generateForField).toHaveBeenLastCalledWith(
      expect.objectContaining({ range: { min: 100, max: 150, unit: "char" } })
    );
  });

  it("falls back to original value on generation error", async () => {
    configure();
    generateForField.mockRejectedValueOnce(new Error("boom"));
    expect(await hook(ctx())).toBe("");
  });

  it("memoizes extracted content across hook calls sharing a request", async () => {
    const extractor = vi.fn(async () => []);
    configure(extractor);
    generateForField.mockResolvedValue("X");
    const shared = ctx();
    await hook(shared);
    await hook(shared);
    expect(extractor).toHaveBeenCalledTimes(1);
  });
});
