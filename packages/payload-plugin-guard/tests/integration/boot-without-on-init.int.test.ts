import { rmSync } from "node:fs";

import { type Endpoint, getPayload, handleEndpoints, type Payload } from "payload";
import { afterAll, beforeAll, expect, it } from "vitest";

import { withAccessPolicy } from "../../src";
import { buildFixtureConfig, policy, temporaryDirectory } from "../support/fixture";

const dir = temporaryDirectory();
const config = withAccessPolicy(policy, buildFixtureConfig(dir));
let payload: Payload;

const late: Endpoint = { method: "post", path: "/late", handler: () => Response.json({}) };

beforeAll(async () => {
  payload = await getPayload({ config, disableOnInit: true });
});

afterAll(async () => {
  await payload?.db.destroy?.();
  rmSync(dir, { recursive: true, force: true });
});

it("serves guarded endpoints from the list the census checked when the config was built", async () => {
  const response = await handleEndpoints({
    config,
    request: new Request("http://localhost/api/notes/ping"),
  });
  expect(response.status).toBe(200);
});

it("refuses endpoints added after the policy when onInit did not run", () => {
  expect(() => payload.config.endpoints.push(late)).toThrow(
    /cannot change after the endpoint census/u
  );
  const pages = payload.collections.pages.config.endpoints as Endpoint[];
  expect(() => pages.push(late)).toThrow(TypeError);
});

it("keeps the endpoints of a config that Payload's reload swaps in without onInit checked", async () => {
  const reloaded = await withAccessPolicy(policy, buildFixtureConfig(dir));
  const cache = (globalThis as { _payload?: Map<string, { reload: boolean }> })._payload;
  const entry = cache?.get("default");
  if (!entry) {
    throw new Error("expected Payload's instance cache");
  }
  entry.reload = true;
  expect((await getPayload({ config: reloaded })).config).toBe(reloaded);
  expect(() => reloaded.endpoints.push(late)).toThrow(/cannot change after the endpoint census/u);
});
