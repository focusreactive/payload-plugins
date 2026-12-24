import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { boot, type Booted, createUser, json, login } from "../support/fixture";
import { fakeSite } from "../support/site";

const site = fakeSite();
let booted: Booted;

beforeAll(async () => {
  vi.stubGlobal("fetch", site.fetchStub);
  booted = await boot({ unsaved: false });
});

afterAll(async () => {
  await booted?.cleanup();
  vi.unstubAllGlobals();
});

it("has no unsaved render when the site only serves its build", async () => {
  await createUser(booted.payload, "users", "admin@test.local", ["admin"]);
  const page = await booted.payload.create({ collection: "pages", data: { title: "p" } as never });
  const auth = await login(booted, "users", "admin@test.local");
  const res = await booted.request(
    "/html-preview/render",
    json({ collection: "pages", id: page.id, data: { title: "x" } }, auth)
  );
  expect(res.status).toBe(404);
  expect(
    (await booted.request(`/html-preview/page/pages/${page.id}`, { headers: auth })).status
  ).toBe(200);
  expect(site.calls).toHaveLength(1);
});
