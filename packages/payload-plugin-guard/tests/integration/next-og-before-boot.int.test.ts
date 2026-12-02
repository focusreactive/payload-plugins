import { rmSync } from "node:fs";

import { REST_GET } from "@payloadcms/next/routes";
import { getPayload, type Payload } from "payload";
import { afterAll, expect, it } from "vitest";

import { census, withAccessPolicy } from "../../src";
import { buildFixtureConfig, policy, temporaryDirectory } from "../support/fixture";

const dir = temporaryDirectory();
let payload: Payload | undefined;

afterAll(async () => {
  await payload?.db.destroy?.();
  rmSync(dir, { recursive: true, force: true });
});

it("boots on the first API request with Next's GET /og added just before the census", async () => {
  const config = await withAccessPolicy(policy, buildFixtureConfig(dir));
  const response = await REST_GET(Promise.resolve(config))(
    new Request("http://localhost/api/access"),
    { params: Promise.resolve({ slug: ["access"] }) }
  );
  expect(response.status).toBe(200);
  payload = await getPayload({ config });
  const og = census(payload).endpoints.find((endpoint) => endpoint.path === "/og");
  expect(og).toMatchObject({ method: "GET", origin: "core" });
});
