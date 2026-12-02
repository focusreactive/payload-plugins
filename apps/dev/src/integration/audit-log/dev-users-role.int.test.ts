import type { Payload, TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { roleOf } from "../../collections/Users";
import { bootDevAppPayload, PASSWORD } from "./bootAuditPayload";

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let admin: TypedUser;

const asAdmin = (data: Record<string, unknown>) =>
  ctx.payload.create({
    collection: "users",
    data: { password: PASSWORD, ...data } as never,
    overrideAccess: false,
    user: admin,
  });

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  const created = await ctx.payload.create({
    collection: "users",
    data: { email: "role-admin@example.com", password: PASSWORD, role: "admin" },
  });
  admin = { ...created, collection: "users" } as TypedUser;
});
afterAll(async () => {
  await ctx?.cleanup();
});

describe("apps/dev users: role", () => {
  it("gives a user created without a role the author role", async () => {
    const created = await asAdmin({ email: "defaulted@example.com" });
    expect(created.role).toBe("author");
  });

  it("rejects a blank role when a signed-in user creates a user", async () => {
    await expect(asAdmin({ email: "blank@example.com", role: null })).rejects.toThrow(
      /field is invalid: Role/u
    );
  });

  it("rejects clearing the role of a user who has one", async () => {
    const created = await asAdmin({ email: "keeps-role@example.com", role: "editor" });
    await expect(
      ctx.payload.update({
        collection: "users",
        id: created.id,
        data: { role: null },
        overrideAccess: false,
        user: admin,
      })
    ).rejects.toThrow(/field is invalid: Role/u);
  });

  it("keeps a role-less legacy user an admin and lets it be saved unchanged", async () => {
    const legacy = await ctx.payload.create({
      collection: "users",
      data: { email: "legacy@example.com", password: PASSWORD, role: null },
    });
    expect(roleOf(legacy)).toBe("admin");

    const saved = await ctx.payload.update({
      collection: "users",
      id: legacy.id,
      data: { title: "Legacy" },
      overrideAccess: false,
      user: admin,
    });
    expect(saved.title).toBe("Legacy");
    expect(saved.role ?? null).toBeNull();
  });
});
