import { type Payload, InMemoryKVAdapter } from "payload";

import { beforeEach, describe, expect, it } from "vitest";

import {
  isUsedRestoreToken,
  markRestoreTokenUsed,
} from "../../src/server/rowOperation/usedRestoreTokens";

const NOW = 1_700_000_000_000;

const TOKEN = { expiresAt: NOW + 60_000, tokenId: "3f0c5b7e-58a4-4f0e-9a51-0d1f2a6b7c8d" };

const LATER_TOKEN = { expiresAt: NOW + 120_000, tokenId: "9d2e1c4a-7b6f-4e3d-8c5b-1a2f3e4d5c6b" };

const KEY_OF_ANOTHER_PLUGIN = "another-plugin:0:kept";

describe("the restore tokens that were used", () => {
  let kv: InMemoryKVAdapter;
  let payload: Payload;

  beforeEach(() => {
    kv = new InMemoryKVAdapter();
    payload = { kv } as unknown as Payload;
  });

  it("do not hold a token before it was used", async () => {
    expect(await isUsedRestoreToken(payload, TOKEN)).toBe(false);
  });

  it("hold a token once it was used, and no other token", async () => {
    await markRestoreTokenUsed(payload, TOKEN, NOW);

    expect(await isUsedRestoreToken(payload, TOKEN)).toBe(true);
    expect(await isUsedRestoreToken(payload, LATER_TOKEN)).toBe(false);
  });

  it("are kept in the store of the project, so another server process knows them", async () => {
    await markRestoreTokenUsed(payload, TOKEN, NOW);
    const inAnotherProcess = { kv } as unknown as Payload;

    expect(await isUsedRestoreToken(inAnotherProcess, TOKEN)).toBe(true);
  });

  it("forget the tokens whose time is over when the next one is used, and keep the rest of the store", async () => {
    await kv.set(KEY_OF_ANOTHER_PLUGIN, true);
    await markRestoreTokenUsed(payload, TOKEN, NOW);

    await markRestoreTokenUsed(payload, LATER_TOKEN, TOKEN.expiresAt);

    expect(await isUsedRestoreToken(payload, TOKEN)).toBe(false);
    expect(await isUsedRestoreToken(payload, LATER_TOKEN)).toBe(true);
    expect(await kv.keys()).toHaveLength(2);
    expect(await kv.has(KEY_OF_ANOTHER_PLUGIN)).toBe(true);
  });

  it("still hold a used token when the expired ones cannot be listed", async () => {
    kv.keys = () => Promise.reject(new Error("The store lists no keys"));

    await markRestoreTokenUsed(payload, TOKEN, NOW);

    expect(await isUsedRestoreToken(payload, TOKEN)).toBe(true);
  });
});
