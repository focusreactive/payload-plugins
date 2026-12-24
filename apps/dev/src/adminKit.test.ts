// @vitest-environment node
import { assertSidebarPlacement } from "@focus-reactive/payload-plugin-admin-kit";
import { expect, it } from "vitest";

import { adminKitOptions } from "./adminKit";

import config from "./payload.config";

it("places every collection and global in the admin sidebar", async () => {
  assertSidebarPlacement(await config);
});

it("keeps Users, the site header and the footer in Settings, out of the sidebar", () => {
  const placed = (adminKitOptions.sidebar?.sections ?? [])
    .flatMap((section) => section.groups.flatMap((group) => group.entries))
    .map((entry) =>
      "collection" in entry ? entry.collection : "global" in entry ? entry.global : ""
    );
  const settings = (adminKitOptions.settings?.entries ?? []).map((entry) =>
    "collection" in entry ? entry.collection : entry.global
  );

  expect(settings).toEqual(["users", "header", "footer"]);
  expect(placed).not.toContain("users");
  expect(placed).not.toContain("header");
  expect(placed).not.toContain("footer");
});
