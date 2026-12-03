import { rmSync } from "node:fs";

import {
  createLocalReq,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";
import { afterAll, beforeAll, expect, it } from "vitest";

import { action, caller, holdsCapability, route, system, withAccessPolicy } from "../../src";
import { buildFixtureConfig, policy, temporaryDirectory } from "../support/fixture";

const CENSUS_FAILED = /the endpoint census failed:\n- POST \/added-at-init: not made by the guard/u;

const dir = temporaryDirectory();
let initialized: Payload | undefined;
const config = withAccessPolicy(
  policy,
  buildFixtureConfig(dir, {
    extend: (base) => ({
      ...base,
      onInit: (payload) => {
        initialized = payload;
        payload.config.endpoints.push({
          method: "post",
          path: "/added-at-init",
          handler: () => Response.json({ served: true }),
        });
      },
    }),
  })
);
const boot = () =>
  getPayload({ config })
    .then(() => "booted")
    .catch((error: Error) => error.message);
let req: PayloadRequest;

beforeAll(async () => {
  expect(await boot()).toMatch(CENSUS_FAILED);
  req = await createLocalReq({}, initialized as Payload);
});

afterAll(async () => {
  await initialized?.db.destroy?.();
  rmSync(dir, { recursive: true, force: true });
});

it("fails every later init of the config with the same error", async () => {
  expect(await boot()).toMatch(CENSUS_FAILED);
  expect(await boot()).toMatch(CENSUS_FAILED);
});

it("refuses a request to the endpoint the census found", async () => {
  const response = await handleEndpoints({
    config,
    request: new Request("http://localhost/api/added-at-init", { method: "POST" }),
  });
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("served");
});

it("refuses the policy's access functions on a Payload made from the config", async () => {
  await expect(
    req.payload.find({ collection: "pages", overrideAccess: false, req })
  ).rejects.toThrow(CENSUS_FAILED);
});

it("refuses caller, system and holdsCapability", async () => {
  expect(() => caller(req)).toThrow(CENSUS_FAILED);
  expect(() => system(req, "read pages for the test", ["pages"])).toThrow(CENSUS_FAILED);
  await expect(holdsCapability(req, { plugin: "notes", capability: "read" })).rejects.toThrow(
    CENSUS_FAILED
  );
});

it("refuses guarded endpoints of the config", async () => {
  const ping = req.payload.config.endpoints.find((endpoint) => endpoint.path === "/notes/ping");
  const response = await ping?.handler(req);
  expect(response?.status).toBe(500);
});

it("refuses route() and action() on the config", async () => {
  const handler = route({ config, method: "GET", kind: "public", handler: () => ({ ok: true }) });
  await expect(handler(new Request("http://localhost/next/route"))).rejects.toThrow(CENSUS_FAILED);
  const run = action({
    config,
    headers: () => new Headers(),
    name: "test",
    kind: "public",
    input: () => undefined,
    handler: () => ({ ok: true }),
  });
  await expect(run()).rejects.toThrow(CENSUS_FAILED);
});
