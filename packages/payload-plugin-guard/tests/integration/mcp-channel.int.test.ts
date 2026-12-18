import { createLocalReq, type Config, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { holdsCapability } from "../../src";
import { bootFixture, type Booted, createUser, isStaff, policy } from "../support/fixture";
import { MACHINE_SECRET, notesPlugin } from "../support/notesPlugin";

const granted = { ...policy.plugins.notes, mcp: { read: isStaff } };

let booted: Booted;
let user: object;

const requestAs = async (strategy?: string) =>
  await createLocalReq(
    {
      user: { ...user, collection: "users", ...(strategy && { _strategy: strategy }) } as TypedUser,
    },
    booted.payload
  );

const callEndpoint = async (path: string, req: PayloadRequest) => {
  const endpoint = booted.payload.config.endpoints.find(
    (candidate) => candidate.path === `/notes${path}`
  );
  const response = (await endpoint?.handler(req)) as Response;
  return { status: response.status, body: await response.text() };
};

beforeAll(async () => {
  booted = await bootFixture({
    policy: { ...policy, plugins: { notes: granted } } as never,
    extend: (config): Config => ({
      ...config,
      plugins: [notesPlugin({ access: granted, secret: MACHINE_SECRET })],
    }),
  });
  user = await createUser(booted.payload, "editor@test.local", ["editor"]);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("a capability over the mcp channel", () => {
  it("is refused on a guarded endpoint without an mcp grant, though the panel gate admits the user", async () => {
    const mcp = await requestAs("mcp-api-key");
    expect((await callEndpoint("/mcp-publish", await requestAs())).status).toBe(200);
    expect((await callEndpoint("/mcp-publish", mcp)).status).toBe(403);
  });

  it("is admitted on a guarded endpoint with the mcp grant and the panel gate", async () => {
    const result = await callEndpoint("/mcp-read", await requestAs("mcp-api-key"));
    expect(result.status).toBe(200);
    expect(JSON.parse(result.body)).toEqual({ channel: "mcp" });
  });

  it("makes holdsCapability false without the mcp grant and true with it", async () => {
    const mcp = await requestAs("mcp-api-key");
    const channels = ["session", "mcp"] as const;
    expect(await holdsCapability(mcp, { plugin: "notes", capability: "publish", channels })).toBe(
      false
    );
    expect(await holdsCapability(mcp, { plugin: "notes", capability: "read", channels })).toBe(
      true
    );
    expect(
      await holdsCapability(await requestAs(), {
        plugin: "notes",
        capability: "publish",
        channels,
      })
    ).toBe(true);
  });
});
