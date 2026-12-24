import { getPayload } from "payload";
import { expect, it } from "vitest";

import { withAccessPolicy } from "../../src";
import { buildFixtureConfig, policy, temporaryDirectory } from "../support/fixture";

const CENSUS_FAILED = /the endpoint census failed:\n- POST \/raw: not made by the guard/u;

it("fails the config with an unregistered endpoint before Payload starts, for every init", async () => {
  const config = withAccessPolicy(
    policy,
    buildFixtureConfig(temporaryDirectory(), {
      extend: (base) => ({
        ...base,
        endpoints: [
          ...(base.endpoints ?? []),
          { method: "post", path: "/raw", handler: () => Response.json({}) },
        ],
      }),
    })
  );
  await expect(config).rejects.toThrow(CENSUS_FAILED);
  const boot = () =>
    getPayload({ config })
      .then(() => "booted")
      .catch((error: Error) => error.message);
  expect(await boot()).toMatch(CENSUS_FAILED);
  expect(await boot()).toMatch(CENSUS_FAILED);
});
