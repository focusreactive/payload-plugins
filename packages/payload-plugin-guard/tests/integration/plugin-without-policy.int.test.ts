import { getPayload } from "payload";
import { expect, it } from "vitest";

import { buildFixtureConfig, temporaryDirectory } from "../support/fixture";

it("makes a guarded plugin refuse to start when the config skipped withAccessPolicy", async () => {
  const config = await buildFixtureConfig(temporaryDirectory());
  await expect(getPayload({ config })).rejects.toThrow(
    'the plugin "notes" needs the config to be passed through withAccessPolicy()'
  );
});
