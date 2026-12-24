import type { Endpoint, PayloadRequest, TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type AdminKitBoot, bootAdminKit } from "./boot";

type Body = { groups: { group: string; items: { id: string; title: string }[] }[] };

const isAdmin = ({ req }: { req: PayloadRequest }) =>
  (req.user as { role?: string } | null)?.role === "admin";

const boot = () =>
  bootAdminKit({
    // Without fallback Payload hands an unknown ?locale= to the endpoint as it is.
    localization: { locales: ["en", "de"], defaultLocale: "en", fallback: false },
    collections: [
      {
        slug: "pages",
        admin: {
          useAsTitle: "title",
          baseFilter: () => ({ archived: { not_equals: true } }),
        },
        versions: { drafts: true },
        fields: [
          { name: "title", type: "text", localized: true },
          { name: "archived", type: "checkbox" },
          { name: "internal", type: "text", access: { read: isAdmin } },
        ],
      },
    ],
    adminKit: {
      search: {
        sources: [
          { collection: "pages", fields: ["title"] },
          { collection: "pages", fields: ["internal"], limit: 1 },
        ],
      },
    },
  });

const searchIn =
  (kit: AdminKitBoot) =>
  async (
    q: string,
    { locale, user = kit.users.admin }: { locale?: string; user?: TypedUser } = {}
  ) => {
    const { handler } = kit.payload.config.endpoints.find(
      ({ path }) => path === "/admin-kit/search"
    ) as Endpoint;
    const req = await kit.asUser(user, { q });
    const response = await handler(Object.assign(req, locale ? { locale } : {}));
    const { groups } = (await response.json()) as Body;
    return groups.map(({ items }) => items.map(({ title }) => title));
  };

const seed = async (kit: AdminKitBoot) => {
  const page = await kit.payload.create({
    collection: "pages" as never,
    data: { title: "Autumn menu", internal: "margin", _status: "published" } as never,
  });
  await kit.payload.update({
    collection: "pages" as never,
    id: page.id,
    data: { title: "Herbstkarte", _status: "published" } as never,
    locale: "de" as never,
  });
  await kit.payload.update({
    collection: "pages" as never,
    id: page.id,
    data: { title: "Winter menu" } as never,
    draft: true,
  });
  await kit.payload.create({
    collection: "pages" as never,
    data: { title: "Winter archive", archived: true, _status: "published" } as never,
  });
};

describe("search on localized drafts", () => {
  let kit: AdminKitBoot;
  let search: ReturnType<typeof searchIn>;

  beforeAll(async () => {
    kit = await boot();
    search = searchIn(kit);
    await seed(kit);
  }, 120_000);

  afterAll(() => kit?.teardown());

  it("finds a renamed draft by the name its list shows, and leaves out what the list filters away", async () => {
    expect(await search("winter")).toEqual([["Winter menu"]]);
    expect(await search("autumn")).toEqual([]);
  });

  it("searches the locale of the request", async () => {
    expect(await search("herbst", { locale: "de" })).toEqual([["Herbstkarte"]]);
    expect(await search("herbst", { locale: "en" })).toEqual([]);
  });

  it("searches the default locale when the request names an unknown one or all of them", async () => {
    const error = vi.spyOn(kit.payload.logger, "error");
    for (const locale of ["xx", "all"]) {
      expect(await search("winter", { locale }), locale).toEqual([["Winter menu"]]);
    }
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("drops a source whose field the viewer cannot read", async () => {
    const error = vi.spyOn(kit.payload.logger, "error").mockImplementation(() => undefined);
    expect(await search("margin")).toEqual([["Winter menu"]]);
    expect(await search("margin", { user: kit.users.editor })).toEqual([]);
    error.mockRestore();
  });
});
