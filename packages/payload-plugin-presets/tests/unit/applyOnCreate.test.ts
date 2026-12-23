import type {
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  PayloadRequest,
} from "payload";

import { describe, expect, it, vi } from "vitest";

import { pageTemplateOnCreateHooks } from "../../src/pageTemplates/applyOnCreate";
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

type OperationArgs = Parameters<CollectionBeforeOperationHook>[0];
type ValidateArgs = Parameters<CollectionBeforeValidateHook>[0];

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

const hooks = pageTemplateOnCreateHooks({
  templatesSlug: "page-templates",
  captured: CAPTURED,
  defaultLocale: undefined,
});

const beforeOperation = async (req: PayloadRequest, data: Record<string, unknown>) => {
  const args: unknown = await hooks.beforeOperation({
    args: { collection: { config: PAGES }, data, req },
    collection: PAGES,
    context: req.context,
    operation: "create",
    req,
  } as unknown as OperationArgs);
  return (args as { data: Record<string, unknown> }).data;
};

const beforeValidate = (req: PayloadRequest, data: Record<string, unknown>): unknown =>
  hooks.beforeValidate({
    collection: PAGES,
    context: req.context,
    data,
    operation: "create",
    req,
  } as unknown as ValidateArgs);

const run = async (template: unknown, filledByFields: Record<string, unknown>) => {
  const { req, warn } = requestOf(template);
  const operated = await beforeOperation(req, {});
  const result = await beforeValidate(req, { ...operated, ...filledByFields });
  return { result, warn };
};

describe("applying a page template in a project with tenants", () => {
  it("takes the template rows out of a document of another tenant", async () => {
    const { result, warn } = await run(templateOf({ id: 2 }), { tenant: 3 });
    expect(result).toEqual({ tenant: 3, layout: [] });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("another tenant"));
  });

  it("takes the template rows out of a document without a tenant when the template has one", async () => {
    const { result, warn } = await run(templateOf({ id: 2 }), {});
    expect(result).toEqual({ layout: [] });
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

describe("applying a page template before the fields run", () => {
  it("hands the template rows to the field hooks of the create", async () => {
    const { req } = requestOf(templateOf());
    expect(await beforeOperation(req, { title: "Hi" })).toMatchObject({
      title: "Hi",
      layout: [{ blockType: "hero" }],
    });
  });

  it("applies the template to the first create of the request only", async () => {
    const { req, findByID } = requestOf(templateOf());
    await beforeOperation(req, {});
    expect(await beforeOperation(req, { title: "Nested" })).toEqual({ title: "Nested" });
    expect(findByID).toHaveBeenCalledTimes(1);
  });

  it("leaves a document it did not fill alone", async () => {
    const { req } = requestOf(templateOf({ id: 2 }));
    const data = { tenant: 3, layout: [{ blockType: "hero", heading: "Own" }] };
    expect(await beforeValidate(req, data)).toBe(data);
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
    expect(wired?.hooks?.beforeValidate).toEqual([ownValidate, expect.any(Function)]);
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
