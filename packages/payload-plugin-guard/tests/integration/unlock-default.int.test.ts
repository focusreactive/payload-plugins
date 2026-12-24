import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootFixture, type Booted, createUser, json, login, policy } from "../support/fixture";

let booted: Booted;
let roleless: Record<string, string>;
let admin: Record<string, string>;

beforeAll(async () => {
  const { unlock: _unlock, ...users } = policy.collections.users;
  booted = await bootFixture({
    policy: { ...policy, collections: { ...policy.collections, users } },
  });
  await createUser(booted.payload, "admin@test.local", ["admin"]);
  await createUser(booted.payload, "roleless@test.local", []);
  await createUser(booted.payload, "victim@test.local", ["viewer"]);
  roleless = await login(booted, "users", "roleless@test.local");
  admin = await login(booted, "users", "admin@test.local");
});

afterAll(async () => {
  await booted.cleanup();
});

describe("unlock on an auth collection whose policy omits it", () => {
  it("refuses a user the policy gives no role", async () => {
    const response = await booted.request(
      "/users/unlock",
      json({ email: "victim@test.local" }, roleless)
    );
    expect(response.status).toBe(403);
  });

  it("refuses an admin too until the policy grants it", async () => {
    const response = await booted.request(
      "/users/unlock",
      json({ email: "victim@test.local" }, admin)
    );
    expect(response.status).toBe(403);
  });
});
