import { describe, expect, it } from "vitest";

import { createSavesToldByTheForm, SAVE_TOLD_KEPT_MS } from "../../src/admin/savesToldByTheForm";

describe("the saves the form of an autosaved document already told the page", () => {
  it("are taken one for each save, for that document alone", () => {
    const told = createSavesToldByTheForm();
    told.remember("page:7");
    told.remember("page:7");

    expect(told.takeOne("header:3")).toBe(false);
    expect(told.takeOne("page:7")).toBe(true);
    expect(told.takeOne("page:7")).toBe(true);
    expect(told.takeOne("page:7")).toBe(false);
  });

  it("are forgotten when no later report took them in time", () => {
    let now = 0;
    const told = createSavesToldByTheForm(() => now);
    told.remember("page:7");
    now += SAVE_TOLD_KEPT_MS;

    expect(told.takeOne("page:7")).toBe(false);
  });
});
