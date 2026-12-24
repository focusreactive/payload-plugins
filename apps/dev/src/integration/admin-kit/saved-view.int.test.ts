import type { CollectionConfig, PayloadRequest, TypedUser, Where } from "payload";
import { combineWhereConstraints } from "payload/shared";
import * as qs from "qs-esm";
import { isValidElement, type ReactElement } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  loadChips,
  PresetChips,
} from "../../../../../packages/payload-plugin-admin-kit/src/list/PresetChips";
import {
  savedViews,
  savedViewWarnings,
} from "../../../../../packages/payload-plugin-admin-kit/src/saved-view";
import { type AdminKitBoot, bootAdminKit } from "./boot";

// The chips import the kit's Payload adapter, which re-exports admin UI the test never renders.
vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));
vi.mock("@payloadcms/ui", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "payload-tenant=tenant-2" }),
}));

type Role = { role?: string } | null;

const baseFilterCalls: { req: PayloadRequest }[] = [];

const quotes: CollectionConfig = {
  slug: "quotes",
  admin: {
    pagination: { defaultLimit: 10 },
    baseListFilter: (args) => {
      baseFilterCalls.push(args as { req: PayloadRequest });
      return { archived: { not_equals: true } };
    },
  },
  enableQueryPresets: true,
  access: {
    read: ({ req }) =>
      (req.user as Role)?.role === "admin"
        ? true
        : req.user
          ? { owner: { equals: req.user.id } }
          : false,
  },
  fields: [
    { name: "status", type: "text" },
    { name: "archived", type: "checkbox" },
    { name: "owner", type: "relationship", relationTo: "users" },
  ],
};

let kit: AdminKitBoot;
let admin: TypedUser;
let editor: TypedUser;
const presetIds: Record<string, string | number> = {};

const createPreset = async (
  key: string,
  user: TypedUser,
  data: { title: string; where: Where; read: Record<string, unknown> }
) => {
  const preset = await kit.payload.create({
    collection: "payload-query-presets",
    user,
    overrideAccess: false,
    data: {
      title: data.title,
      relatedCollection: "quotes",
      where: data.where,
      access: {
        read: data.read,
        update: { constraint: "onlyMe" },
        delete: { constraint: "onlyMe" },
      },
    } as never,
  });
  presetIds[key] = preset.id;
};

beforeAll(async () => {
  kit = await bootAdminKit({ collections: [quotes] });
  ({ admin, editor } = kit.users);

  const seed = [
    { status: "new", owner: editor.id },
    { status: "new", owner: editor.id },
    { status: "new", owner: editor.id, archived: true },
    { status: "quoted", owner: editor.id },
    { status: "new", owner: admin.id },
  ];
  for (const data of seed) {
    await kit.payload.create({ collection: "quotes", data: data as never });
  }

  const everyone = { constraint: "everyone" };
  await createPreset("new", admin, {
    title: "New",
    where: { status: { equals: "new" } },
    read: everyone,
  });
  await createPreset("newer", admin, {
    title: "New",
    where: { status: { equals: "quoted" } },
    read: everyone,
  });
  await createPreset("quoted", admin, {
    title: "Quoted",
    where: { status: { equals: "quoted" } },
    read: everyone,
  });
  await createPreset("mine", editor, {
    title: "Mine",
    where: { status: { equals: "new" } },
    read: { constraint: "onlyMe" },
  });
  await createPreset("admins", admin, {
    title: "Admins only",
    where: { status: { equals: "new" } },
    read: { constraint: "specificUsers", users: [admin.id] },
  });
  await createPreset("deleted", admin, {
    title: "Gone",
    where: { status: { equals: "new" } },
    read: everyone,
  });
  await kit.payload.delete({ collection: "payload-query-presets", id: presetIds.deleted ?? "" });
});

afterAll(async () => {
  await kit?.teardown();
});

const listViewCount = async (req: PayloadRequest, href: string) => {
  const [, search = ""] = href.split("?");
  const query = qs.parse(search, { depth: 10 }) as { preset?: string; where?: Where };
  let where = query.where;
  if (!where && query.preset) {
    const preset = await kit.payload.findByID({
      collection: "payload-query-presets",
      id: query.preset,
      depth: 0,
    });
    where = (preset as { where?: Where }).where;
  }
  const { totalDocs } = await kit.payload.find({
    collection: "quotes",
    where: combineWhereConstraints([where, { archived: { not_equals: true } }]),
    limit: 1,
    overrideAccess: false,
    user: req.user,
    req,
  });
  return totalDocs;
};

describe("finding a saved view", () => {
  it("takes the oldest shared preset with the title and counts its list as the viewer", async () => {
    const req = await kit.asUser(editor);
    const view = await savedViews(req).find({ collection: "quotes", title: "New" });

    expect(view?.id).toBe(presetIds.new);
    expect(view?.list.href).toBe(`/admin/collections/quotes?preset=${String(presetIds.new)}`);
    expect(await view?.list.count()).toBe(2);
    expect(await listViewCount(req, view?.list.href ?? "")).toBe(2);
  });

  it("ignores a private preset, even for its owner", async () => {
    const req = await kit.asUser(editor);
    expect(await savedViews(req).find({ collection: "quotes", title: "Mine" })).toBeUndefined();
  });

  it("finds only presets the viewer may read", async () => {
    const asEditor = savedViews(await kit.asUser(editor));
    const asAdmin = savedViews(await kit.asUser(admin));

    expect(await asEditor.find({ collection: "quotes", title: "Admins only" })).toBeUndefined();
    expect((await asAdmin.find({ collection: "quotes", title: "Admins only" }))?.id).toBe(
      presetIds.admins
    );
  });

  it("applies the base filter once per count", async () => {
    const req = await kit.asUser(editor);
    const view = await savedViews(req).find({ collection: "quotes", title: "New" });
    const before = baseFilterCalls.length;

    await view?.list.count();

    expect(baseFilterCalls.length - before).toBe(1);
  });

  it("looks each title up once per request", async () => {
    const req = await kit.asUser(editor);
    const find = vi.spyOn(kit.payload, "find");

    const views = savedViews(req);
    await Promise.all([
      views.find({ collection: "quotes", title: "Quoted" }),
      views.queue("missing"),
      views.find({ collection: "quotes", title: "Quoted" }),
    ]);

    const lookups = find.mock.calls.filter(([args]) => args.collection === "payload-query-presets");
    find.mockRestore();
    expect(lookups).toHaveLength(1);
  });
});

describe("the open list's saved view", () => {
  const currentFor = async (
    user: () => TypedUser,
    open: { urlPreset?: string | null; stored?: string | number | null }
  ) => savedViews(await kit.asUser(user())).current({ collection: "quotes", ...open });

  it("takes the URL preset, where an empty one means none", async () => {
    expect(
      await currentFor(() => editor, { urlPreset: String(presetIds.quoted), stored: presetIds.new })
    ).toBe(String(presetIds.quoted));
    expect(
      await currentFor(() => editor, { urlPreset: "", stored: presetIds.new })
    ).toBeUndefined();
  });

  it("takes the stored preset when the URL names none", async () => {
    expect(await currentFor(() => editor, { stored: presetIds.new })).toBe(presetIds.new);
    expect(await currentFor(() => editor, { urlPreset: null, stored: presetIds.mine })).toBe(
      presetIds.mine
    );
  });

  it("drops a deleted preset, or one the viewer cannot read, as Payload's list then applies none", async () => {
    expect(await currentFor(() => editor, { stored: presetIds.deleted })).toBeUndefined();
    expect(await currentFor(() => editor, { stored: presetIds.admins })).toBeUndefined();
    expect(await currentFor(() => admin, { stored: presetIds.admins })).toBe(presetIds.admins);
  });
});

describe("preset chips", () => {
  it("counts each chip as the list it links to, and marks the stored preset current", async () => {
    const req = await kit.asUser(editor);
    const chips = await loadChips(req, {
      collection: "quotes",
      presets: ["New", "Mine", "Quoted"],
      active: presetIds.quoted,
    });

    expect(chips.map(({ key, count, active }) => [key, count, active])).toEqual([
      [String(presetIds.new), 2, false],
      [String(presetIds.quoted), 1, true],
      ["all", 3, false],
    ]);
    for (const chip of chips) {
      expect(await listViewCount(req, chip.href)).toBe(chip.count);
    }
  });

  it("reads through a request that carries the incoming headers, so a tenant cookie reaches baseFilter", async () => {
    baseFilterCalls.length = 0;
    const element = await PresetChips({
      collectionSlug: "quotes",
      i18n: (await kit.asUser(editor)).i18n,
      payload: kit.payload,
      presets: ["New"],
      user: editor,
    } as never);

    expect(isValidElement(element)).toBe(true);
    expect((element as ReactElement).type).toBe("nav");
    expect(baseFilterCalls.length).toBeGreaterThan(0);
    for (const { req } of baseFilterCalls) {
      expect(req.headers.get("cookie")).toBe("payload-tenant=tenant-2");
    }
  });
});

describe("saved view warnings", () => {
  it("names a queue or chip whose title matches no shared preset, and a title two presets carry", async () => {
    const warnings = await savedViewWarnings(kit.payload, {
      queues: { review: { collection: "quotes", preset: "New", label: "New" } },
      lists: { quotes: { chips: { presets: ["Quoted", "Waiting", "Mine"] } } },
    });

    expect(warnings).toEqual([
      expect.stringContaining("any admin user can share a saved view"),
      'admin-kit: 2 shared presets on "quotes" are titled "New"; queue "review" uses the oldest. Rename the others.',
      'admin-kit: list chip "Waiting" names the preset "Waiting" on "quotes", but no shared preset has that title, so the chip is hidden. Create the preset in the list and share it with everyone, or fix the title in lists.quotes.chips.presets.',
      'admin-kit: list chip "Mine" names the preset "Mine" on "quotes", but no shared preset has that title, so the chip is hidden. Create the preset in the list and share it with everyone, or fix the title in lists.quotes.chips.presets.',
    ]);
  });
});
