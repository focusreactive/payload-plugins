import { expect, it } from "vitest";

import { bootFixture } from "../support/fixture";

it("fails the boot on a custom endpoint that sits on a collection", async () => {
  const boot = bootFixture({
    extend: (config) => ({
      ...config,
      collections: (config.collections ?? []).map((collection) =>
        collection.slug === "pages"
          ? {
              ...collection,
              endpoints: [
                { method: "patch", path: "/:id", handler: () => Response.json({ shadowed: true }) },
              ],
            }
          : collection
      ),
    }),
  });
  await expect(boot).rejects.toThrow(
    /PATCH \/:id on the collection pages: custom collection endpoints are not allowed/u
  );
});
