import type { PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { claimsOf } from "@/lib/auth/oidc/claims";
import { getOIDCConfig } from "@/lib/auth/oidc/config";
import { findOrCreateSsoUser, SsoSubjectMismatchError } from "@/lib/auth/utils/user";

type Row = { id: number; email: string; role: string; ssoSubject?: string | null };

const { rows } = vi.hoisted(() => ({ rows: [] as Row[] }));

vi.mock("@focus-reactive/payload-plugin-guard", () => ({
  system: () => ({
    create: async ({ data }: { data: Omit<Row, "id"> }) => {
      const row = { ...data, id: rows.length + 1 };
      rows.push(row);
      return row;
    },
    find: async ({ where }: { where: Record<string, { equals: string }> }) => {
      const [[field, { equals }]] = Object.entries(where) as [[keyof Row, { equals: string }]];
      return { docs: rows.filter((row) => row[field] === equals) };
    },
    update: async ({ data, id }: { data: Partial<Row>; id: number }) => {
      const row = rows.find((candidate) => candidate.id === id) as Row;
      Object.assign(row, data);
      return row;
    },
  }),
}));

const req = { payload: { logger: { info: vi.fn() } } } as unknown as PayloadRequest;
const signIn = (email: string, subject: string) =>
  findOrCreateSsoUser(req, { displayName: "Name", email, subject }, "editor");

describe("findOrCreateSsoUser", () => {
  beforeEach(() => {
    rows.length = 0;
  });

  it("creates an account that stores the provider subject", async () => {
    const user = await signIn("new@example.com", "https://idp#1");
    expect(user).toMatchObject({
      email: "new@example.com",
      role: "editor",
      ssoSubject: "https://idp#1",
    });
  });

  it("links an existing account without a subject on its first sign-in and keeps its role", async () => {
    rows.push({ email: "admin@example.com", id: 1, role: "admin" });
    const user = await signIn("admin@example.com", "https://idp#1");
    expect(user).toMatchObject({ id: 1, role: "admin", ssoSubject: "https://idp#1" });
    expect(rows).toHaveLength(1);
  });

  it("signs in by subject even after the provider email changed", async () => {
    rows.push({ email: "old@example.com", id: 1, role: "editor", ssoSubject: "https://idp#1" });
    const user = await signIn("renamed@example.com", "https://idp#1");
    expect(user.id).toBe(1);
  });

  it("refuses an account linked to a different subject", async () => {
    rows.push({ email: "admin@example.com", id: 1, role: "admin", ssoSubject: "https://idp#1" });
    await expect(signIn("admin@example.com", "https://idp#2")).rejects.toBeInstanceOf(
      SsoSubjectMismatchError
    );
    expect(rows[0]?.ssoSubject).toBe("https://idp#1");
  });
});

describe("oidc config and claims", () => {
  it("turns PKCE on unless it is switched off", () => {
    vi.stubEnv("OIDC_ISSUER", "https://idp.example.com");
    vi.stubEnv("OIDC_CLIENT_ID", "client");
    vi.stubEnv("OIDC_CLIENT_SECRET", "dummy");
    vi.stubEnv("OIDC_ALLOWED_EMAIL_DOMAINS", "example.com");
    try {
      vi.stubEnv("OIDC_USE_PKCE", "");
      expect(getOIDCConfig()?.usePkce).toBe(true);
      vi.stubEnv("OIDC_USE_PKCE", "false");
      expect(getOIDCConfig()?.usePkce).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("reads the nonce claim", () => {
    expect(claimsOf({ nonce: "n", sub: "s" }).nonce).toBe("n");
    expect(claimsOf({ sub: "s" }).nonce).toBeNull();
  });
});
