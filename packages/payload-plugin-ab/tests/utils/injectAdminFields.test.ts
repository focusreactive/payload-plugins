import type { CollectionConfig, Field } from "payload";
import { describe, expect, it } from "vitest";

import { injectAdminFields } from "../../src/utils/injectAdminFields";

const lockOnVariants = (field: Field) => ({ ...field, custom: { locked: true } }) as Field;
const tools = {
  hooks: {
    variantLink: () => undefined,
    pendingPercentages: () => undefined,
    slugLock: () => undefined,
    inheritedLock: () => () => undefined,
  },
  lockOnVariants,
} as never;

const slug: Field = { name: "slug", type: "text" };
const title: Field = { name: "title", type: "text" };

const inject = (fields: Field[], abConfig: Record<string, unknown> = {}) =>
  injectAdminFields(
    { slug: "pages", fields } as CollectionConfig,
    { generatePath: () => null, ...abConfig } as never,
    tools
  );

type Condition = (data: Record<string, unknown>) => boolean;
const conditionOf = (field: unknown) =>
  (field as { admin?: { condition?: Condition } }).admin?.condition;

const expectHiddenOnVariant = (field: unknown) => {
  const condition = conditionOf(field);
  expect(condition).toBeTypeOf("function");
  expect(condition!({ _abVariantOf: 1 })).toBe(false);
  expect(condition!({})).toBe(true);
};

describe("injectAdminFields: hiding the slug field on variants", () => {
  it("hides a top-level slug", () => {
    const result = inject([title, slug]);
    expectHiddenOnVariant(result.fields.find((f) => "name" in f && f.name === "slug"));
  });

  it("hides a slug inside an unnamed group", () => {
    const result = inject([{ type: "group", label: "URL", fields: [slug] } as Field, title]);
    const group = result.fields.find((f) => f.type === "group") as { fields: Field[] };
    expectHiddenOnVariant(group.fields[0]);
  });

  it("hides a slug inside a row and a collapsible", () => {
    const row = inject([{ type: "row", fields: [slug] }]).fields.find((f) => f.type === "row");
    expectHiddenOnVariant((row as { fields: Field[] }).fields[0]);

    const collapsible = inject([{ type: "collapsible", label: "SEO", fields: [slug] }]).fields.find(
      (f) => f.type === "collapsible"
    );
    expectHiddenOnVariant((collapsible as { fields: Field[] }).fields[0]);
  });

  it("hides a slug in a collapsible inside an unnamed tab", () => {
    const result = inject([
      {
        type: "tabs",
        tabs: [{ label: "Meta", fields: [{ type: "collapsible", label: "URL", fields: [slug] }] }],
      },
    ]);
    const tabs = result.fields.find((f) => f.type === "tabs") as {
      tabs: { fields: { fields: Field[] }[] }[];
    };
    expectHiddenOnVariant(tabs.tabs[0]!.fields[0]!.fields[0]);
  });

  it("does not touch a same-named field inside a named group, named tab or array", () => {
    const fields: Field[] = [
      { type: "group", name: "meta", fields: [slug] },
      { type: "tabs", tabs: [{ name: "seo", fields: [slug] }] },
      { type: "array", name: "items", fields: [slug] },
    ];
    const result = inject(fields);
    const group = result.fields.find((f) => "name" in f && f.name === "meta") as {
      fields: Field[];
    };
    const tabs = result.fields.find((f) => f.type === "tabs") as { tabs: { fields: Field[] }[] };
    const array = result.fields.find((f) => "name" in f && f.name === "items") as {
      fields: Field[];
    };
    expect(conditionOf(group.fields[0])).toBeUndefined();
    expect(conditionOf(tabs.tabs[0]!.fields[0])).toBeUndefined();
    expect(conditionOf(array.fields[0])).toBeUndefined();
  });

  it("hides the tenant field inside a row, using the top-level name of a dotted path", () => {
    const tenant: Field = { name: "tenant", type: "relationship", relationTo: "tenants" };
    const result = inject([{ type: "row", fields: [tenant, slug] }], { tenantField: "tenant.id" });
    const row = result.fields.find((f) => f.type === "row") as { fields: Field[] };
    expectHiddenOnVariant(row.fields[0]);
  });

  it("keeps the field's own condition on original pages", () => {
    const ownCondition = (data: Record<string, unknown>) => data.kind === "landing";
    const result = inject([{ name: "slug", type: "text", admin: { condition: ownCondition } }]);
    const condition = conditionOf(result.fields.find((f) => "name" in f && f.name === "slug"))!;
    expect(condition({ kind: "landing" })).toBe(true);
    expect(condition({ kind: "home" })).toBe(false);
    expect(condition({ kind: "landing", _abVariantOf: 1 })).toBe(false);
  });

  it("locks the slug, and locks or hides inherited fields inside named groups", () => {
    const isLocked = (field: unknown) =>
      Boolean((field as { custom?: { locked?: boolean } }).custom?.locked);
    const canonical: Field = { name: "canonical", type: "text" };
    const result = inject(
      [
        slug,
        title,
        { type: "group", name: "meta", fields: [{ type: "row", fields: [canonical, title] }] },
      ],
      { inheritedFields: { title: "readOnly", "meta.canonical": "hidden" } }
    );
    const named = (name: string) => result.fields.find((f) => "name" in f && f.name === name);
    expect(isLocked(named("slug"))).toBe(true);
    expect(isLocked(named("title"))).toBe(true);
    expect(conditionOf(named("title"))).toBeUndefined();
    const [row] = (named("meta") as { fields: { fields: Field[] }[] }).fields;
    expect(isLocked(row!.fields[0])).toBe(true);
    expectHiddenOnVariant(row!.fields[0]);
    expect(isLocked(row!.fields[1])).toBe(false);
  });

  it("honours a custom slugField", () => {
    const result = inject([{ type: "row", fields: [{ name: "path", type: "text" }, slug] }], {
      slugField: "path",
    });
    const row = result.fields.find((f) => f.type === "row") as { fields: Field[] };
    expectHiddenOnVariant(row.fields[0]);
    expect(conditionOf(row.fields[1])).toBeUndefined();
  });
});
