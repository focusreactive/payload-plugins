import { buildFieldSchemaMap } from "@payloadcms/ui/utilities/buildFieldSchemaMap/index";
import { initI18n } from "@payloadcms/translations";
import type { PayloadRequest, SanitizedConfig } from "payload";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { rowsFieldConfigAt } from "../../../../packages/payload-plugin-visual-editing/dist/admin/inlineEditing/rowsFieldConfig.js";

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

type FieldHookOfTheConfig = (args: { operation: string; value: unknown }) => unknown;

const sectionsHook = (): FieldHookOfTheConfig => {
  const page = config.collections.find(({ slug }) => slug === "page");
  const sections = page?.flattenedFields.find((field) => field.name === "blocks");
  const [hook] = sections?.type === "blocks" ? (sections.hooks?.beforeValidate ?? []) : [];
  if (!hook) throw new Error("the sections of a page have no hook");
  return hook as unknown as FieldHookOfTheConfig;
};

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
    const req = { payload: { collections: {}, find }, user } as unknown as PayloadRequest;

    const templates = await templatesOfTheConfig()({ blockSlugs: ["hero"], locale: "en", req });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "presets",
        depth: 0,
        fallbackLocale: false,
        locale: "en",
        overrideAccess: false,
        user,
      })
    );
    expect(templates).toEqual([
      { blockType: "hero", data: { title: "Launch" }, id: "5", label: "Launch hero" },
    ]);
  });
});

describe("the sections of a new page", () => {
  const STARTER = [
    { blockType: "content" },
    { blockType: "testimonialsList" },
    { blockType: "faq" },
  ];

  it("are the starter sections for a page created without any", () => {
    expect(sectionsHook()({ operation: "create", value: undefined })).toEqual(STARTER);
  });

  it("stay empty for a page created with an empty list, as a seed or a copy of an empty page is", () => {
    expect(sectionsHook()({ operation: "create", value: [] })).toEqual([]);
    expect(sectionsHook()({ operation: "create", value: null })).toBeNull();
  });

  it("stay what the page was created with, and what an update holds", () => {
    const given = [{ blockType: "faq" }];

    expect(sectionsHook()({ operation: "create", value: given })).toBe(given);
    expect(sectionsHook()({ operation: "update", value: undefined })).toBeUndefined();
    expect(sectionsHook()({ operation: "update", value: [] })).toEqual([]);
  });
});

describe("the sections of a page, as visual editing asks Payload for the state of a new one", () => {
  const PAGE = "page";

  const pageFields = () => {
    const page = config.collections.find(({ slug }) => slug === PAGE);
    if (!page) throw new Error("the page collection is not configured");
    return page.fields;
  };

  const schemaMapOfThePage = async () => {
    const i18n = await initI18n({ config: config.i18n, context: "client", language: "en" });
    return buildFieldSchemaMap({ collectionSlug: PAGE, config, i18n: i18n as never })
      .fieldSchemaMap;
  };

  it.each(["blocks", "hero"])(
    "has %s under the schema path Payload keeps, with each of its blocks",
    async (path) => {
      const schemaMap = await schemaMapOfThePage();
      const referencedBlocks = Object.fromEntries(
        (config.blocks ?? []).map((block) => [block.slug, block])
      );

      const rows = rowsFieldConfigAt(
        { fields: pageFields() as never, slug: PAGE },
        path,
        { [path]: { rows: [], value: 0 } },
        referencedBlocks as never
      );

      expect(schemaMap.get(String(rows?.schemaPath))).toMatchObject({ name: path, type: "blocks" });
      expect(rows?.blocks.length).toBeGreaterThan(0);
      for (const { slug } of rows?.blocks ?? []) {
        expect(schemaMap.get(`${rows?.schemaPath}.${String(slug)}`)).toMatchObject({ slug });
      }
      expect(schemaMap.has(`${PAGE}.${path}`)).toBe(false);
    }
  );
});

describe("the field that hides a section, as visual editing is told of it", () => {
  const HIDDEN = "_hidden";

  it("is named to the receiver of row operations of the page", () => {
    const page = config.collections.find(({ slug }) => slug === "page");
    const controls = page?.admin.components?.edit?.beforeDocumentControls ?? [];

    expect(controls).toContainEqual(
      expect.objectContaining({
        clientProps: expect.objectContaining({ rowVisibilityField: HIDDEN }),
      })
    );
  });

  it("is a checkbox of the sections of a page", () => {
    const page = config.collections.find(({ slug }) => slug === "page");
    const sections = page?.flattenedFields.find((field) => field.name === "blocks");
    const blocks = sections?.type === "blocks" ? sections.blocks : [];
    const withTheField = blocks.filter((block) =>
      block.fields.some(
        (field) => "name" in field && field.name === HIDDEN && field.type === "checkbox"
      )
    );

    expect(withTheField.length).toBeGreaterThan(0);
  });
});
