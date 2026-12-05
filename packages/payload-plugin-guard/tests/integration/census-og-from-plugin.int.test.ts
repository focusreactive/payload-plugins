import { expect, it } from "vitest";

import { bootFixture } from "../support/fixture";

it("does not take a GET /og added during onInit for Next's own route", async () => {
  const boot = bootFixture({
    extend: (config) => ({
      ...config,
      onInit: (payload) => {
        payload.config.endpoints.push({
          method: "get",
          path: "/og",
          handler: () => Response.json({}),
        });
      },
    }),
  });
  await expect(boot).rejects.toThrow(/GET \/og: not made by the guard/u);
});
