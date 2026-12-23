import type {
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  PayloadRequest,
} from "payload";

import { describe, expect, it, vi } from "vitest";

import { applyPageTemplateOnCreate } from "../../src/pageTemplates/applyOnCreate";
import { wirePageTemplates } from "../../src/pageTemplates/wire";

const LAYOUT = [{ name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [] }] }];

const PAGES = { slug: "pages", fields: LAYOUT } as unknown as CollectionConfig;

const CAPTURED = [{ path: "layout", localizedAt: null, blockSlugs: ["hero"] }];

const OWN_ROWS = [{ blockType: "hero", heading: "Own" }];

const templateOf = (tenant?: unknown) => ({
  id: 5,
  collection: "pages",
  content: { layout: [{ blockType: "hero", id: "template-row" }] },
  ...(tenant !== undefined && { tenant }),
});

const pagesWithTenant = (defaultValue: unknown) =>
  ({
    ...PAGES,
    fields: [
      { name: "tenant", type: "relationship", relationTo: "tenants", defaultValue },
      ...LAYOUT,
    ],
  }) as unknown as CollectionConfig;

const requestOf = (template: unknown) => {
  const warn = vi.fn();
  const findByID = vi.fn(async () => template);
  const payload = {
    collections: { "page-templates": {} },
    config: { blocks: [] },
    db: { defaultIDType: "number" },
    findByID,
    logger: { warn },
  };
  const req = {
    context: {},
    payload,
    query: { pageTemplate: "5" },
    user: { id: 1 },
  } as unknown as PayloadRequest;
  return { req, warn, findByID };
};

const hook = applyPageTemplateOnCreate({
  templatesSlug: "page-templates",
  captured: CAPTURED,
  defaultLocale: undefined,
});

const create = async (
  req: PayloadRequest,
  data: Record<string, unknown>,
  collection: CollectionConfig = PAGES,
  extra: Record<string, unknown> = {}
) => {
  const args: unknown = await hook({
    args: { collection: { config: collection }, data, req, ...extra },
    collection,
    context: req.context,
    operation: "create",
    req,
  } as unknown as Parameters<CollectionBeforeOperationHook>[0]);
  return (args as { data: Record<string, unknown> }).data;
};

describe("applying a page template in a project with tenants", () => {
  it("leaves a document of another tenant as it was", async () => {
    const { req, warn } = requestOf(templateOf({ id: 2 }));
    const data = { tenant: 3, layout: OWN_ROWS };
    expect(await create(req, data)).toBe(data);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("another tenant"));
  });

  it("leaves a document without a tenant alone when the template has one", async () => {
    const { req, warn } = requestOf(templateOf({ id: 2 }));
    const data = {};
    expect(await create(req, data)).toBe(data);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("another tenant"));
  });

  it("applies a template of the document's tenant", async () => {
    const { req } = requestOf(templateOf({ id: 2 }));
    expect(await create(req, { tenant: 2 })).toEqual({
      tenant: 2,
      layout: [{ blockType: "hero" }],
    });
  });

  it("applies a template when neither side holds a tenant", async () => {
    const { req } = requestOf(templateOf());
    expect(await create(req, {})).toEqual({ layout: [{ blockType: "hero" }] });
  });

  it("takes the tenant the document gets by default", async () => {
    const { req } = requestOf(templateOf({ id: 2 }));
    const defaultValue = vi.fn(({ req: of }: { req: PayloadRequest }) => (of === req ? 2 : 3));
    expect(await create(req, {}, pagesWithTenant(defaultValue))).toEqual({
      layout: [{ blockType: "hero" }],
    });
    expect(defaultValue).toHaveBeenCalledWith(expect.objectContaining({ user: req.user }));
  });

  it("leaves a document whose default tenant is another one alone", async () => {
    const { req } = requestOf(templateOf({ id: 2 }));
    const data = { layout: OWN_ROWS };
    expect(
      await create(
        req,
        data,
        pagesWithTenant(() => ({ id: 3 }))
      )
    ).toBe(data);
  });
});

describe("applying a page template before the fields run", () => {
  it("applies the template to the first create of the request only", async () => {
    const { req, findByID } = requestOf(templateOf());
    await create(req, {});
    expect(await create(req, { title: "Nested" })).toEqual({ title: "Nested" });
    expect(findByID).toHaveBeenCalledTimes(1);
  });

  it("leaves a duplicate alone", async () => {
    const { req, findByID } = requestOf(templateOf());
    const data = { layout: OWN_ROWS };
    expect(await create(req, data, PAGES, { duplicateFromID: 4 })).toBe(data);
    expect(findByID).not.toHaveBeenCalled();
  });
});

describe("wiring the page templates into a collection", () => {
  it("runs the collection's own hooks first", () => {
    const ownValidate: CollectionBeforeValidateHook = ({ data }) => data;
    const ownOperation: CollectionBeforeOperationHook = ({ args }) => args;
    const [wired] = wirePageTemplates(
      [{ ...PAGES, hooks: { beforeOperation: [ownOperation], beforeValidate: [ownValidate] } }],
      { slug: "page-templates", collections: { pages: CAPTURED } },
      undefined,
      undefined
    );
    expect(wired?.hooks?.beforeOperation).toEqual([ownOperation, expect.any(Function)]);
    expect(wired?.hooks?.beforeValidate).toEqual([ownValidate]);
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
