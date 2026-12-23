import type { CollectionBeforeValidateHook, CollectionConfig, PayloadRequest } from "payload";

import { describe, expect, it, vi } from "vitest";

import { applyPageTemplateOnCreate } from "../../src/pageTemplates/applyOnCreate";
import { wirePageTemplates } from "../../src/pageTemplates/wire";

const LAYOUT = [{ name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [] }] }];

const PAGES = { slug: "pages", fields: LAYOUT } as unknown as CollectionConfig;

const CAPTURED = [{ path: "layout", localizedAt: null, blockSlugs: ["hero"] }];

const templateOf = (tenant?: unknown) => ({
  id: 5,
  collection: "pages",
  content: { layout: [{ blockType: "hero", id: "template-row" }] },
  ...(tenant !== undefined && { tenant }),
});

const run = async (template: unknown, data: Record<string, unknown>) => {
  const warn = vi.fn();
  const payload = {
    collections: { "page-templates": {} },
    config: { blocks: [] },
    db: { defaultIDType: "number" },
    findByID: vi.fn(async () => template),
    logger: { warn },
  };
  const req = {
    payload,
    query: { pageTemplate: "5" },
    user: { id: 1 },
  } as unknown as PayloadRequest;
  const hook = applyPageTemplateOnCreate({
    templatesSlug: "page-templates",
    captured: CAPTURED,
    defaultLocale: undefined,
  });
  const result: unknown = await hook({
    collection: PAGES,
    context: {},
    data,
    operation: "create",
    req,
  } as unknown as Parameters<CollectionBeforeValidateHook>[0]);
  return { result, warn };
};

describe("applying a page template in a project with tenants", () => {
  it("leaves a document of another tenant alone", async () => {
    const data = { tenant: 3 };
    const { result, warn } = await run(templateOf({ id: 2 }), data);
    expect(result).toBe(data);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("another tenant"));
  });

  it("leaves a document without a tenant alone when the template has one", async () => {
    const data = {};
    const { result, warn } = await run(templateOf({ id: 2 }), data);
    expect(result).toBe(data);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("another tenant"));
  });

  it("applies a template of the document's tenant", async () => {
    const { result } = await run(templateOf({ id: 2 }), { tenant: 2 });
    expect(result).toEqual({ tenant: 2, layout: [{ blockType: "hero" }] });
  });

  it("applies a template when neither side holds a tenant", async () => {
    const { result } = await run(templateOf(), {});
    expect(result).toEqual({ layout: [{ blockType: "hero" }] });
  });
});

describe("wiring the page templates into a collection", () => {
  it("runs the collection's own beforeValidate hooks first", () => {
    const own: CollectionBeforeValidateHook = ({ data }) => data;
    const [wired] = wirePageTemplates(
      [{ ...PAGES, hooks: { beforeValidate: [own] } }],
      { slug: "page-templates", collections: { pages: CAPTURED } },
      undefined,
      undefined
    );
    const hooks = wired?.hooks?.beforeValidate ?? [];
    expect(hooks).toHaveLength(2);
    expect(hooks[0]).toBe(own);
    expect(hooks[1]).not.toBe(own);
  });

  it("adds a hidden create form field left out of list columns and bulk edits", () => {
    const [wired] = wirePageTemplates(
      [PAGES],
      { slug: "page-templates", collections: { pages: CAPTURED } },
      undefined,
      undefined
    );
    const added = wired?.fields.at(-1);
    expect(added).toMatchObject({
      type: "ui",
      admin: {
        disableBulkEdit: true,
        disableListColumn: true,
        components: {
          Field: {
            path: "@focus-reactive/payload-plugin-presets/rsc#ApplyPageTemplateOnCreate",
            serverProps: { templatesSlug: "page-templates", captured: CAPTURED },
          },
        },
      },
    });
  });
});
