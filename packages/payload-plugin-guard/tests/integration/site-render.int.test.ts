import { createLocalReq, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { and, filter, or, site, siteRender } from "../../src";
import { bootFixture, type Booted, createUser, login, pagesRead, policy } from "../support/fixture";

const published = filter(() => ({ title: { not_equals: "Hidden" } }));

let booted: Booted;
let viewer: TypedUser;

beforeAll(async () => {
  booted = await bootFixture({
    policy: {
      ...policy,
      collections: {
        ...policy.collections,
        pages: { ...policy.collections.pages, read: or(pagesRead, and(siteRender, published)) },
        customers: { ...policy.collections.customers, read: siteRender },
      },
      globals: { settings: { ...policy.globals.settings, read: siteRender } },
    },
    extend: (config) => ({
      ...config,
      collections: (config.collections ?? []).map((collection) =>
        collection.slug === "pages"
          ? {
              ...collection,
              fields: [
                ...collection.fields,
                { name: "author", type: "relationship" as const, relationTo: "customers" as const },
              ],
            }
          : collection
      ),
    }),
  });
  const { payload } = booted;
  viewer = {
    ...(await createUser(payload, "viewer@test.local", ["viewer"])),
    collection: "users",
  } as unknown as TypedUser;
  const authorId = (
    await payload.create({
      collection: "customers",
      data: { email: "ada@test.local", name: "Ada", password: "customer-pass-1" },
    })
  ).id;
  await payload.create({
    collection: "pages",
    data: { title: "Shown", author: authorId } as never,
  });
  await payload.create({ collection: "pages", data: { title: "Hidden" } });
  await payload.updateGlobal({ slug: "settings", data: { siteName: "Site" } });
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("site reads", () => {
  it("reads what the policy gives the site, with relations populated under the same rule", async () => {
    const { docs } = await site(booted.payload).find({ collection: "pages", depth: 1 });

    expect(docs.map((doc) => doc.title)).toEqual(["Shown"]);
    expect((docs[0] as unknown as { author: { name: string } }).author.name).toBe("Ada");
    expect(await site(booted.payload).count({ collection: "customers" })).toEqual({ totalDocs: 1 });
    expect((await site(booted.payload).findGlobal({ slug: "settings" })).siteName).toBe("Site");
    expect(
      await site(booted.payload).findByIDOrNull({ collection: "pages", id: 999_999 })
    ).toBeNull();
  });

  it("refuses a Local API read without the site marker, with or without a user", async () => {
    const { payload } = booted;

    await expect(
      payload.find({ collection: "customers", overrideAccess: false })
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      payload.find({ collection: "customers", overrideAccess: false, user: viewer })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("refuses the request the admin panel builds for its own views", async () => {
    const req = await createLocalReq({ user: viewer }, booted.payload);

    expect(req.payloadAPI).toBe("local");
    await expect(
      booted.payload.find({ collection: "customers", overrideAccess: false, req })
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      booted.payload.findGlobal({ slug: "settings", overrideAccess: false, req })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("refuses REST callers, signed in or not", async () => {
    const headers = await login(booted, "users", "viewer@test.local");

    expect((await booted.request("/customers")).status).toBe(403);
    expect((await booted.request("/customers", { headers })).status).toBe(403);
    expect((await booted.request("/globals/settings", { headers })).status).toBe(403);
  });

  it("does not accept a marker copied into the context as plain data", async () => {
    const forged = { "@focus-reactive/payload-plugin-guard/site-render": {} };

    await expect(
      booted.payload.find({ collection: "customers", context: forged, overrideAccess: false })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("refuses options that would turn access off or reuse another request", async () => {
    const req = await createLocalReq({}, booted.payload);
    const options = { collection: "customers" as const };

    for (const extra of [{ overrideAccess: true }, { req }, { showHiddenFields: true }]) {
      expect(() => site(booted.payload).find({ ...options, ...extra } as never)).toThrow(
        /site\(\) does not accept/u
      );
    }
  });
});
