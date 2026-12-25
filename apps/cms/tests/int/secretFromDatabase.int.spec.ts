import { afterEach, describe, expect, it, vi } from "vitest";

import { secretFromDatabase } from "@/lib/utils/secretFromDatabase";

const PASSWORD = "npg_Generated123";
const DERIVED_SECRET = "a90800e00e0973016880ce53c17e4e851d49b16da61dc1b07c177152af6df6f9";
const NEON_HOST = "ep-quiet-rain-a1b2c3d4.eu-central-1.aws.neon.tech";

const neon = ({ host = NEON_HOST, password = PASSWORD } = {}) =>
  `postgresql://neondb_owner:${password}@${host}/neondb?sslmode=require`;

const secretInConfig = async (ownSecret: string) => {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", neon());
  vi.stubEnv("PAYLOAD_SECRET", ownSecret);
  const config = await (await import("@payload-config")).default;
  return config.secret;
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the secret derived from the database", () => {
  it("comes from the password that Neon generated", () => {
    expect(secretFromDatabase(neon())).toBe(DERIVED_SECRET);
  });

  it("stays the same when only the host of the database changes", () => {
    expect(secretFromDatabase(neon({ host: NEON_HOST.replace(".", "-pooler.") }))).toBe(
      DERIVED_SECRET
    );
  });

  it("changes with the password", () => {
    const secret = secretFromDatabase(neon({ password: "npg_Another45678" }));
    expect(secret).toMatch(/^[0-9a-f]{64}$/u);
    expect(secret).not.toBe(DERIVED_SECRET);
  });

  it.each([
    ["a password that a person may have chosen", "postgres://postgres:postgres@localhost/cms"],
    ["a host that continues after neon.tech", neon({ host: "ep.neon.tech.example.com" })],
    ["a host that only ends like Neon", neon({ host: "notneon.tech" })],
    ["a Neon address without a password", `postgresql://neondb_owner@${NEON_HOST}/neondb`],
    ["a broken address", "not an address"],
    ["no address", undefined],
  ])("is empty for %s, so Payload refuses to start", (_case, databaseUrl) => {
    expect(secretFromDatabase(databaseUrl)).toBe("");
  });
});

describe("the secret in the Payload config", () => {
  it("is PAYLOAD_SECRET when it is set", async () => {
    expect(await secretInConfig("from-the-owner")).toBe("from-the-owner");
  });

  it("is derived from the database when PAYLOAD_SECRET is empty", async () => {
    expect(await secretInConfig("")).toBe(DERIVED_SECRET);
  });
});
