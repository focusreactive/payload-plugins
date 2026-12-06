import { describe, it, expect } from "vitest";

import { capabilityOf } from "../capabilities.js";
import type { TranslatorAction } from "../../../../types/TranslatorAction.js";

const EVERY_ACTION: readonly TranslatorAction[] = [
  "enqueue",
  "enqueue-list",
  "run",
  "cancel",
  "document-status",
  "collection-status",
  "document-staleness",
  "dismiss-staleness",
  "translate-field",
];

describe("which capability each action asks for", () => {
  it("asks translateInBulk only where a caller queues a list", () => {
    const inBulk = EVERY_ACTION.filter((action) => capabilityOf(action) === "translateInBulk");

    expect(inBulk).toEqual(["enqueue-list"]);
  });

  it("asks translate for every other action", () => {
    const asking = EVERY_ACTION.filter((action) => action !== "enqueue-list").map(capabilityOf);

    expect(new Set(asking)).toEqual(new Set(["translate"]));
  });

  it("answers for every action the routes can name", () => {
    expect(
      EVERY_ACTION.map(capabilityOf).filter(Boolean),
      "an action with no capability would reach its handler unasked"
    ).toHaveLength(EVERY_ACTION.length);
  });

  it("never asks publish or manageJobs at the door", () => {
    const atTheDoor = new Set(EVERY_ACTION.map(capabilityOf));

    expect(
      [...atTheDoor].filter((c) => c === "publish" || c === "manageJobs"),
      "both are decided inside a handler, by what the request asked for"
    ).toEqual([]);
  });
});
