import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { boot, type Booted, createUser, json, login, manifestOf } from "../support/fixture";

let booted: Booted;
let admin: Record<string, string>;
let recordId: number;

const forged = { "/en/home": [{ bucket: "x", rewritePath: "/api/users", passPercentage: 99 }] };

beforeAll(async () => {
  booted = await boot();
  await createUser(booted.payload, "admin@test.local", ["admin"]);
  admin = await login(booted, "users", "admin@test.local");
  const parent = await booted.payload.create({
    collection: "pages" as never,
    data: { slug: "home", _status: "published" } as never,
    overrideAccess: true,
  });
  await booted.payload.create({
    collection: "pages" as never,
    data: {
      slug: "home--v",
      _status: "published",
      _abVariantOf: parent.id,
      _abPassPercentage: 10,
    } as never,
    overrideAccess: true,
  });
  const { docs } = await booted.payload.find({ collection: "ab-experiments" as never });
  recordId = docs[0]?.id as number;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("the manifest global", () => {
  it("can be read by anyone, because the site middleware reads it without a session", async () => {
    const response = await booted.request("/globals/_abManifest");
    expect(response.status).toBe(200);
    const body = (await response.json()) as { manifest: Record<string, unknown> };
    expect(Object.keys(body.manifest)).toEqual(["/en/home", "/de/home"]);
  });

  it("cannot be written over REST by anyone, an admin included", async () => {
    for (const who of [{}, admin]) {
      const response = await booted.request(
        "/globals/_abManifest",
        json({ manifest: forged }, who)
      );
      expect(response.status).toBe(403);
    }
    expect((await manifestOf(booted.payload))?.["/en/home"]?.[0]?.rewritePath).toBe("/en/home--v");
  });
});

describe("the experiments collection", () => {
  it("cannot be created, changed or deleted over REST by anyone, an admin included", async () => {
    for (const who of [{}, admin]) {
      const created = await booted.request(
        "/ab-experiments",
        json(
          {
            manifestKey: "/x",
            parentDocId: "1",
            parentCollection: "pages",
            startedAt: new Date().toISOString(),
          },
          who
        )
      );
      const updated = await booted.request(
        `/ab-experiments/${recordId}`,
        json({ manifestKey: "/forged" }, who, "PATCH")
      );
      const deleted = await booted.request(`/ab-experiments/${recordId}`, {
        method: "DELETE",
        headers: who,
      });
      expect([created.status, updated.status, deleted.status]).toEqual([403, 403, 403]);
    }
    const { docs } = await booted.payload.find({ collection: "ab-experiments" as never });
    expect(docs.map((doc) => (doc as { manifestKey?: string }).manifestKey).sort()).toEqual([
      "/de/home",
      "/en/home",
    ]);
  });

  it("is not readable anonymously", async () => {
    const response = await booted.request("/ab-experiments");
    expect(response.status).toBe(403);
  });
});
