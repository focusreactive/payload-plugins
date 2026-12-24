import { expect, it } from "vitest";

import { bootFixture } from "../support/fixture";

it("fails the boot on a root endpoint that is neither guarded nor allowed", async () => {
  const boot = bootFixture({
    extend: (config) => ({
      ...config,
      onInit: (payload) => {
        payload.config.endpoints.push({
          method: "post",
          path: "/added-at-init",
          handler: () => Response.json({}),
        });
      },
    }),
  });
  await expect(boot).rejects.toThrow(
    /the endpoint census failed:\n- POST \/added-at-init: not made by the guard/u
  );
});
