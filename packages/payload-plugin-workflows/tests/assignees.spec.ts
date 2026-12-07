import { describe, expect, it } from "vitest";

import { decodeAssignees, encodeAssignees, userToken } from "../src/assignees.js";

describe("assignee tokens", () => {
  it("keeps a separator typed in an id inside that id", () => {
    const stored = encodeAssignees({ users: ["x|u:other|r:admin"], roles: ["editor"] });
    expect(decodeAssignees(stored)).toEqual({ users: ["x|u:other|r:admin"], roles: ["editor"] });
    expect(stored?.includes(userToken("other"))).toBe(false);
  });

  it("round-trips ids with the escape character", () => {
    const stored = encodeAssignees({ users: ["a%7Cb", "50%"], roles: [] });
    expect(decodeAssignees(stored)).toEqual({ users: ["a%7Cb", "50%"], roles: [] });
  });

  it("stores an ordinary id as it is", () => {
    expect(encodeAssignees({ users: ["12"], roles: ["editor"] })).toBe("|u:12|r:editor|");
  });
});
