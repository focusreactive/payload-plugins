import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { holdsCapability } from "../../src";
import { bootFixture, type Booted, createUser, PASSWORD } from "../support/fixture";

let booted: Booted;

const requestAs = async (user: object | undefined, collection = "users", strategy?: string) =>
  await createLocalReq(
    {
      user: user
        ? ({
            ...user,
            collection,
            ...(strategy && { _strategy: strategy }),
          } as unknown as TypedUser)
        : undefined,
    },
    booted.payload
  );

let editor: PayloadRequest;
let viewer: PayloadRequest;

beforeAll(async () => {
  booted = await bootFixture();
  editor = await requestAs(await createUser(booted.payload, "editor@test.local", ["editor"]));
  viewer = await requestAs(await createUser(booted.payload, "viewer@test.local", ["viewer"]));
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("holdsCapability", () => {
  it("answers with the plugin's gate from the policy for a panel user", async () => {
    expect(await holdsCapability(editor, { plugin: "notes", capability: "publish" })).toBe(true);
    expect(await holdsCapability(viewer, { plugin: "notes", capability: "publish" })).toBe(false);
    expect(await holdsCapability(viewer, { plugin: "notes", capability: "read" })).toBe(true);
  });

  it("answers no to an anonymous caller, a user of another auth collection and an unlisted channel", async () => {
    const customer = await booted.payload.create({
      collection: "customers",
      data: { email: "customer@test.local", password: PASSWORD },
      overrideAccess: true,
    });
    const check = { plugin: "notes", capability: "read" };
    expect(await holdsCapability(await requestAs(undefined), check)).toBe(false);
    expect(await holdsCapability(await requestAs(customer, "customers"), check)).toBe(false);
    const viaKey = await requestAs(viewer.user ?? undefined, "users", "api-key");
    expect(await holdsCapability(viaKey, check)).toBe(false);
    expect(await holdsCapability(viaKey, { ...check, channels: ["session", "api-key"] })).toBe(
      true
    );
  });

  it("throws on a plugin or capability that does not exist", async () => {
    await expect(holdsCapability(editor, { plugin: "ghost", capability: "read" })).rejects.toThrow(
      /the plugin "ghost" has no capability "read"/u
    );
    await expect(
      holdsCapability(editor, { plugin: "notes", capability: "delete" })
    ).rejects.toThrow(/has no capability "delete"/u);
  });
});
