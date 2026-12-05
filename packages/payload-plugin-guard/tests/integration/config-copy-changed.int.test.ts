import { expect, it } from "vitest";

import { bootFixture } from "../support/fixture";

it("names what changed when Payload gets a copy of the config changed after the policy", async () => {
  const boot = bootFixture({ afterPolicy: (config) => ({ ...config, globals: [] }) });
  await expect(boot).rejects.toThrow(
    "Payload got a copy of the config that withAccessPolicy() returned, with globals changed after the policy was applied"
  );
});
