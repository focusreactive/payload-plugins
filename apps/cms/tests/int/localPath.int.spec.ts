import { describe, expect, it } from "vitest";

import { localPath } from "@/lib/utils/localPath";

describe("localPath", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(localPath("/en/blog?x=1#a")).toBe("/en/blog?x=1#a");
    expect(localPath("/")).toBe("/");
  });

  it.each([
    null,
    "",
    "en/blog",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "/.//evil.com",
    "/%2e//evil.com",
    "/..//evil.com",
    "/a/..//evil.com",
    "/./\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
  ])("rejects %j", (value) => {
    expect(localPath(value)).toBeNull();
  });
});
