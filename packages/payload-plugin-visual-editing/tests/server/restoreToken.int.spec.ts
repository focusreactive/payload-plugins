import { describe, expect, it } from "vitest";

import {
  openRemovedRow,
  RESTORE_TOKEN_LIMIT_BYTES,
  RESTORE_TOKEN_TTL_MS,
  sealRemovedRow,
} from "../../src/server/rowOperation/restoreToken";

const SECRET = "a secret of the project";

const NOW = 1_700_000_000_000;

const PLACE = '["pages:7","layout",null,"en","users:1"]';

const REMOVED = {
  after: "a",
  expiresAt: NOW + RESTORE_TOKEN_TTL_MS,
  inOtherLocales: { de: { blockType: "hero", id: "b", title: "Geheimnis" } },
  tokenId: "3f0c5b7e-58a4-4f0e-9a51-0d1f2a6b7c8d",
  row: { blockType: "hero", concealed: "kept-from-the-page", id: "b", title: "Title of B" },
};

const sealed = () => String(sealRemovedRow(REMOVED, PLACE, SECRET));

const everyReadingOf = (token: string): string =>
  [token, Buffer.from(token, "base64url").toString("latin1")].join("\n");

describe("the token that puts a removed row back", () => {
  it("carries the row, its values of other locales, the row it came after, its own id and when it ends, and is opened with the secret at its place", () => {
    expect(openRemovedRow(sealed(), PLACE, SECRET, NOW)).toEqual(REMOVED);
  });

  it("shows nothing of what the row holds, neither a name nor a value, to whoever holds it", () => {
    const read = everyReadingOf(sealed());

    for (const held of ["concealed", "kept-from-the-page", "Title of B", "Geheimnis", "hero"]) {
      expect(read).not.toContain(held);
    }
  });

  it("is another token each time, though it holds the same row", () => {
    expect(sealed()).not.toBe(sealed());
  });

  it("is not opened with another secret, at another place, for another user, or with anything changed in it", () => {
    const token = sealed();
    const bytes = Buffer.from(token, "base64url");
    bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 1;

    expect(openRemovedRow(token, PLACE, "another secret", NOW)).toBeNull();
    expect(
      openRemovedRow(token, '["pages:8","layout",null,"en","users:1"]', SECRET, NOW)
    ).toBeNull();
    expect(
      openRemovedRow(token, '["pages:7","layout",null,"en","users:2"]', SECRET, NOW)
    ).toBeNull();
    expect(openRemovedRow(bytes.toString("base64url"), PLACE, SECRET, NOW)).toBeNull();
    expect(openRemovedRow("not a token", PLACE, SECRET, NOW)).toBeNull();
    expect(openRemovedRow("", PLACE, SECRET, NOW)).toBeNull();
  });

  it("is opened no longer once its time is over", () => {
    const token = sealed();

    expect(openRemovedRow(token, PLACE, SECRET, REMOVED.expiresAt - 1)).not.toBeNull();
    expect(openRemovedRow(token, PLACE, SECRET, REMOVED.expiresAt)).toBeNull();
  });

  it("is not opened when it carries no id of its own", () => {
    const { tokenId: _tokenId, ...withoutAnId } = REMOVED;
    const token = String(sealRemovedRow(withoutAnId as never, PLACE, SECRET));

    expect(openRemovedRow(token, PLACE, SECRET, NOW)).toBeNull();
  });

  it("is not made for a row too large to carry", () => {
    const large = { ...REMOVED, row: { id: "b", text: "x".repeat(RESTORE_TOKEN_LIMIT_BYTES) } };

    expect(sealRemovedRow(large, PLACE, SECRET)).toBeNull();
  });
});
