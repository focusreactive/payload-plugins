// @vitest-environment node
import { assertSidebarPlacement } from "@focus-reactive/payload-plugin-admin-kit";
import { it } from "vitest";

import config from "./payload.config";

it("places every collection and global in the admin sidebar", async () => {
  assertSidebarPlacement(await config);
});
