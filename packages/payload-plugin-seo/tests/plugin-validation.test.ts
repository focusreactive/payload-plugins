import { anyone } from "@focus-reactive/payload-plugin-guard";
import type { Config } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getResolvedThresholds } from "../src/config";
import { DEFAULT_SEO_THRESHOLDS, KEYPHRASES_COLLECTION_SLUG } from "../src/constants";
import { seoPlugin } from "../src/plugin";
import type { SeoPluginConfig } from "../src/types/config";

const incoming = { collections: [{ slug: "page", fields: [] }] } as unknown as Config;
const access = { viewKeyphrases: anyone, editKeyphrases: anyone, generate: anyone };
const page = { slug: "page", extractContentPath: "@/page#default" };

const install = (config: Partial<SeoPluginConfig>) =>
  seoPlugin({ ...config, access } as SeoPluginConfig & { access: typeof access })(incoming);

const slugsOf = (config: Config) => config.collections?.map((c) => c.slug);
const endpointsOf = (config: Config) => config.endpoints?.map((e) => `${e.method} ${e.path}`);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("seoPlugin config validation", () => {
  it("warns and registers nothing but the capability lookup when collections are empty", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await install({ collections: [] });
    expect(slugsOf(result)).toEqual(["page"]);
    expect(endpointsOf(result)).toEqual(["get /seo/capabilities"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("at least one collection slug"));
  });

  it("does NOT warn when disabled flag is set (silent opt-out)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await install({ disabled: true, collections: [page] });
    expect(slugsOf(result)).toEqual(["page"]);
    expect(endpointsOf(result)).toEqual(["get /seo/capabilities"]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("drops a collection missing extractContentPath and warns (keeps valid ones)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await install({ collections: [page, { slug: "bad" } as never] });
    expect(slugsOf(result)).toEqual(["page", KEYPHRASES_COLLECTION_SLUG]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"bad"'));
  });

  it("no-ops when no collection has a valid extractContentPath", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await install({ collections: [{ slug: "bad" } as never] });
    expect(slugsOf(result)).toEqual(["page"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("valid extractContentPath"));
  });

  it("adds the keyphrase index by default and leaves it out when it is off", async () => {
    expect(slugsOf(await install({ collections: [page] }))).toContain(KEYPHRASES_COLLECTION_SLUG);
    const off = await install({ collections: [page], keyphraseIndex: false });
    expect(slugsOf(off)).toEqual(["page"]);
    expect(endpointsOf(off)).toEqual(["get /seo/capabilities"]);
  });

  it("registers generation only with an API key in the options", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-from-env");
    const withoutKey = await install({ collections: [page], keyphraseIndex: false });
    expect(endpointsOf(withoutKey)).not.toContain("post /seo/generate");
    vi.unstubAllEnvs();

    const withKey = await install({
      collections: [page],
      keyphraseIndex: false,
      generation: { apiKey: "sk-test" },
    });
    expect(endpointsOf(withKey)).toContain("post /seo/generate");
  });

  it("throws at init for invalid thresholds", async () => {
    await expect(
      install({ collections: [page], thresholds: { keyphraseDensity: { min: 4, max: 3 } } })
    ).rejects.toThrow(/thresholds\.keyphraseDensity\.min \(4\) must be lower than/u);
  });

  it("keeps the thresholds it resolved at init for the publish hooks", async () => {
    await install({ collections: [page], thresholds: { titleWidth: { max: 650 } } });

    expect(getResolvedThresholds().titleWidth).toEqual({ max: 650 });
    expect(getResolvedThresholds().textLength).toEqual(DEFAULT_SEO_THRESHOLDS.textLength);
  });
});
