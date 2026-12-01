import type { PayloadRequest, SanitizedConfig } from "payload";
import { beforeAll, describe, expect, it, vi } from "vitest";

const TEMPLATES_PATH = "/visual-editing/block-templates";
const TEMPLATE_PATH = "/visual-editing/block-template";

type Templates = (args: {
  req: PayloadRequest;
  blockSlugs: string[];
  locale: string | undefined;
}) => Promise<{ id: string; label: string; blockType: string; data: Record<string, unknown> }[]>;

let config: SanitizedConfig;

beforeAll(async () => {
  vi.stubEnv("PAYLOAD_SECRET", "block-templates-test-secret");
  vi.stubEnv("DATABASE_URL", "postgres://block-templates-test@localhost:1/never-connected");
  config = await (await import("@payload-config")).default;
});

const templatesOfTheConfig = (): Templates => {
  const visualEditing = config.custom?.visualEditing as { blockTemplates?: Templates } | undefined;
  if (!visualEditing?.blockTemplates) throw new Error("no block templates are configured");
  return visualEditing.blockTemplates;
};

describe("the section templates in the block picker of visual editing", () => {
  it("are offered by the presets plugin under the key visual editing reads them from", () => {
    expect(typeof templatesOfTheConfig()).toBe("function");
  });

  it("are served by the endpoints of visual editing", () => {
    const paths = config.endpoints.map(({ path }) => path);

    expect(paths).toEqual(expect.arrayContaining([TEMPLATES_PATH, TEMPLATE_PATH]));
  });

  it("are read from the presets collection as the user of the request", async () => {
    const user = { id: 3 };
    const find = vi.fn(async () => ({
      docs: [
        {
          id: 5,
          name: "Launch hero",
          presetBlock: [{ blockType: "hero", id: "row", title: "Launch" }],
        },
      ],
    }));
    const req = { payload: { find }, user } as unknown as PayloadRequest;

    const templates = await templatesOfTheConfig()({ blockSlugs: ["hero"], locale: "en", req });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "presets", locale: "en", overrideAccess: false, user })
    );
    expect(templates).toEqual([
      { blockType: "hero", data: { title: "Launch" }, id: "5", label: "Launch hero" },
    ]);
  });
});
