import { describe, expect, it } from "vitest";
import type { Config, Field } from "payload";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { documentTranslation } from "../../../../composition/modules/index.js";
import { CollectionFieldClashError } from "../errors/CollectionFieldClashError.js";
import { translateDocumentControl } from "../../../../composition/components/index.js";
import type { ComponentContext } from "../ComponentContext.interface.js";
import { boot } from "./bootWith.js";
import {
  RIGHT,
  bootComponents,
  component,
  editSlot,
  freshCollection,
  listSlot,
} from "./componentFixtures.js";

const WRAPPER =
  "@focus-reactive/payload-plugin-translator/client/shared/ui/GuardedTarget/GuardedTarget.server";

const seen: ComponentContext[] = [];

describe("the context a component receives", () => {
  it("has exactly the keys settings, addSlot and addColumn, and is frozen", async () => {
    await bootComponents([component((ctx) => seen.push(ctx))]);
    const [ctx] = seen;

    expect(Reflect.ownKeys(ctx as object)).toEqual(["settings", "addSlot", "addColumn"]);
    expect(Object.isFrozen(ctx)).toBe(true);
    expect(Object.isFrozen(ctx?.settings)).toBe(true);
  });

  it("carries the normalised basePath, and an empty one stays empty", async () => {
    seen.length = 0;
    await bootComponents([component((ctx) => seen.push(ctx))], { basePath: "/i18n/" });
    await bootComponents([component((ctx) => seen.push(ctx))], { basePath: "" });

    expect(seen.map((ctx) => ctx.settings)).toEqual([{ basePath: "/i18n" }, { basePath: "" }]);
  });

  it("is the same for a built-in component and a hand-written one", async () => {
    seen.length = 0;
    const spy = component((ctx) => seen.push(ctx));
    const builtIn = translateDocumentControl();
    await bootComponents([
      spy,
      {
        ...builtIn,
        attach: (ctx) => {
          seen.push(ctx);
          builtIn.attach(ctx);
        },
      },
    ]);

    expect(Reflect.ownKeys(seen[0] as object)).toEqual(Reflect.ownKeys(seen[1] as object));
  });
});

describe("a slot", () => {
  const slotOf = (extra: object = {}) =>
    component((ctx) =>
      ctx.addSlot({
        slot: "beforeListTable",
        component: { path: "/components/ExportButton", exportName: "ExportButton" },
        right: RIGHT,
        props: ({ slug }) => ({ collectionSlug: slug }),
        ...extra,
      })
    );

  it("puts the wrapper in the slot, with the host's target and computed props", async () => {
    const { posts } = await bootComponents([slotOf()]);

    const [entry] = listSlot(posts);
    expect(entry?.path).toBe(WRAPPER);
    expect(entry?.serverProps.target).toEqual({
      path: "/components/ExportButton",
      exportName: "ExportButton",
    });
    expect(entry?.serverProps.props).toEqual({ collectionSlug: "posts" });
    expect(Object.keys(entry as object).sort()).toEqual(["path", "serverProps"]);
    expect(Object.keys(entry?.serverProps as object).sort()).toEqual(["gate", "props", "target"]);
  });

  it("puts beforeDocumentControls under edit and leaves an unmanaged collection untouched", async () => {
    const { posts, other } = await bootComponents([slotOf({ slot: "beforeDocumentControls" })]);

    expect(editSlot(posts)).toHaveLength(1);
    expect(listSlot(posts)).toHaveLength(0);
    expect(other.admin).toBeUndefined();
  });

  it("resolves the gate at attach: the function the right table holds, not a copy", async () => {
    const mine = () => true;
    const { posts } = await bootComponents([slotOf()], {
      access: { translate: mine, translateInBulk: mine, publish: mine, manageJobs: mine },
    });

    expect(listSlot(posts)[0]?.serverProps.gate).toBe(mine);
  });

  it("refuses an unknown right at the call, naming the target and the right", async () => {
    const attempt = bootComponents([slotOf({ right: { module: "translator", right: "nothing" } })]);

    await expect(attempt).rejects.toThrow(TranslatorConfigError);
    await expect(attempt).rejects.toThrow(/ExportButton.*translator\.nothing/);
  });

  it("refuses a right of a module that is not listed", async () => {
    const attempt = bootComponents([slotOf({ right: { module: "audit", right: "export" } })], {
      modules: [documentTranslation()],
    });

    await expect(attempt).rejects.toThrow(/audit\.export/);
  });

  it("accepts a right of any listed module, with or without `needs`", async () => {
    const { posts } = await bootComponents([
      slotOf({ right: { module: "translator:document-translation", right: "publish" } }),
    ]);

    expect(listSlot(posts)).toHaveLength(1);
  });

  it("lists the target under admin.dependencies", async () => {
    const { config } = await bootComponents([slotOf()]);
    const dependencies = (config as Config).admin?.dependencies ?? {};

    expect(Object.values(dependencies)).toContainEqual({
      type: "component",
      path: "/components/ExportButton#ExportButton",
    });
  });
});

describe("a column", () => {
  const column = (extra: object = {}) =>
    component((ctx) =>
      ctx.addColumn({
        name: "audit",
        label: "Audit",
        cell: { path: "/components/AuditCell" },
        right: RIGHT,
        ...extra,
      })
    );

  it("is a stored-nothing ui field behind the wrapper, marked as the plugin's", async () => {
    const { posts } = await bootComponents([column()]);

    const field = posts.fields.find((f) => "name" in f && f.name === "audit") as Field & {
      admin: { components: { Cell: { path: string; serverProps: { target: unknown } } } };
    };
    expect(field).toMatchObject({
      name: "audit",
      label: "Audit",
      type: "ui",
      admin: { disableListColumn: false },
      custom: { translatorKitField: true },
    });
    expect(field.admin.components.Cell.path).toBe(WRAPPER);
    expect(field.admin.components.Cell.serverProps.target).toEqual({
      path: "/components/AuditCell",
    });
  });

  it("is not added to an unmanaged collection", async () => {
    const { other } = await bootComponents([column()]);

    expect(other.fields.some((f) => "name" in f && f.name === "audit")).toBe(false);
  });

  it("refuses a name the collection already has", async () => {
    const taken = freshCollection("posts");
    taken.fields.push({ name: "audit", type: "text" });

    await expect(
      boot({ collections: [taken], components: [column()], host: { collections: [taken] } })
    ).rejects.toThrow(CollectionFieldClashError);
  });

  it("is one field when the same column is added twice, and refused when the two differ", async () => {
    const { posts } = await bootComponents([column(), column()]);
    expect(posts.fields.filter((f) => "name" in f && f.name === "audit")).toHaveLength(1);

    await expect(
      bootComponents([column(), column({ cell: { path: "/components/Other" } })])
    ).rejects.toThrow(/two components add the column "audit"/);
  });
});
