import { describe, expect, it } from "vitest";

import {
  readRemovedRow,
  RESTORE_TOKEN_LIMIT_BYTES,
  RESTORE_TOKEN_TTL_MS,
  signRemovedRow,
} from "../../src/server/rowOperation/restoreToken";

const SECRET = "a secret of the project";

const NOW = 1_700_000_000_000;

const REMOVED = {
  after: "a",
  expiresAt: NOW + RESTORE_TOKEN_TTL_MS,
  field: '["pages:7","layout",null,"en"]',
  row: { blockType: "hero", id: "b", title: "B" },
};

describe("the token that puts a removed row back", () => {
  it("carries the row, the row it came after, its field and when it ends, and is read back with the secret", () => {
    const token = signRemovedRow(REMOVED, SECRET);

    expect(readRemovedRow(String(token), SECRET, NOW)).toEqual(REMOVED);
  });

  it("is not read with another secret, with anything changed in it, or without its signature", () => {
    const token = String(signRemovedRow(REMOVED, SECRET));
    const [payload, signature] = token.split(".");
    const ofAnotherField = Buffer.from(
      JSON.stringify({ ...REMOVED, field: '["pages:8","layout",null,"en"]' })
    ).toString("base64url");

    expect(readRemovedRow(token, "another secret", NOW)).toBeNull();
    expect(readRemovedRow(`${ofAnotherField}.${signature}`, SECRET, NOW)).toBeNull();
    expect(readRemovedRow(String(payload), SECRET, NOW)).toBeNull();
    expect(readRemovedRow("not a token", SECRET, NOW)).toBeNull();
  });

  it("is read no longer once its time is over", () => {
    const token = String(signRemovedRow(REMOVED, SECRET));

    expect(readRemovedRow(token, SECRET, REMOVED.expiresAt - 1)).not.toBeNull();
    expect(readRemovedRow(token, SECRET, REMOVED.expiresAt)).toBeNull();
  });

  it("is not made for a row too large to carry", () => {
    const large = { ...REMOVED, row: { id: "b", text: "x".repeat(RESTORE_TOKEN_LIMIT_BYTES) } };

    expect(signRemovedRow(large, SECRET)).toBeNull();
  });
});
