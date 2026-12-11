import { describe, expect, it } from "vitest";

import { userKey } from "../userKey.js";

describe("naming a signed-in user", () => {
  it("is null for nobody", () => {
    expect(userKey(null)).toBeNull();
    expect(userKey(undefined)).toBeNull();
  });

  it("is null for a user object that carries no id", () => {
    expect(userKey({})).toBeNull();
    expect(userKey({ collection: "users" })).toBeNull();
  });

  it("joins the auth collection and the id", () => {
    expect(userKey({ id: "u1", collection: "users" })).toBe("users:u1");
    expect(userKey({ id: 7, collection: "admins" })).toBe("admins:7");
  });

  it("is the bare id when the collection is not a string", () => {
    expect(userKey({ id: 7 })).toBe("7");
    expect(userKey({ id: 7, collection: 3 })).toBe("7");
  });

  it("gives a server user and a client user of one account the same name", () => {
    const server = { id: "u1", collection: "users", _strategy: "local-jwt" };
    const client = { id: "u1", collection: "users", email: "a@b.c" };

    expect(userKey(server)).toBe(userKey(client));
  });

  it("tells two accounts of different collections with one id apart", () => {
    expect(userKey({ id: 1, collection: "users" })).not.toBe(
      userKey({ id: 1, collection: "admins" })
    );
  });
});
