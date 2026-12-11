import { describe, expect, it } from "vitest";

import { readJson } from "../readJson.js";

describe("readJson", () => {
  it("reads valid JSON", () => {
    expect(readJson('{"a":[1,"b"]}')).toEqual({ a: [1, "b"] });
  });

  it.each(["}{", "", "undefined"])("reads %j as null instead of throwing", (text) => {
    expect(readJson(text)).toBeNull();
  });
});
