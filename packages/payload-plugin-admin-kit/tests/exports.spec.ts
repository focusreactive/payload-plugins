import { describe, expect, it } from "vitest";

import * as kit from "../src/index.js";

describe("package root", () => {
  it("exports the viewer list, and no longer countAsViewer", () => {
    expect(kit.viewerList).toBeTypeOf("function");
    expect(kit.findAsViewer).toBeTypeOf("function");
    expect(kit).not.toHaveProperty("countAsViewer");
  });
});
