import { defineAccessPolicy, withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { buildConfig, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CSV_COLUMNS } from "../../src/export/serialize";
import { auditLogPlugin } from "../../src/plugin";
import {
  auditEvents,
  type Booted,
  boot,
  createUser,
  json,
  login,
  PASSWORD,
  policy,
  type Role,
} from "./fixture";

let booted: Booted;
const users = {} as Record<Role, TypedUser>;
const auth = {} as Record<Role | "customer", Record<string, string>>;

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  for (const role of ["admin", "editor", "viewer"] as const) {
    users[role] = await createUser(payload, `${role}@example.com`, [role]);
    auth[role] = await login(booted, "users", `${role}@example.com`);
  }
  await payload.create({
    collection: "customers",
    data: { email: "customer@example.com", password: PASSWORD } as never,
    overrideAccess: true,
  });
  auth.customer = await login(booted, "customers", "customer@example.com");
  for (const role of ["admin", "editor"] as const) {
    const response = await booted.request(
      "/posts",
      json({ title: `By ${role}`, _status: "published" }, auth[role])
    );
    expect(response.status).toBe(201);
  }
});

afterAll(async () => {
  await booted?.cleanup();
});

const exportCsv = (headers: Record<string, string> = {}) =>
  booted.request("/audit-log/export?format=csv", { headers });

const exportsRecorded = async () => (await auditEvents(booted.payload, "audit.export")).length;

describe("the export endpoint refuses whoever may not export", () => {
  const cases: [string, () => Record<string, string>, number][] = [
    ["an anonymous caller", () => ({}), 401],
    ["a user of another auth collection", () => auth.customer, 403],
    ["a panel user without the export capability", () => auth.viewer, 403],
  ];

  for (const [who, headers, status] of cases) {
    it(`refuses ${who} with ${status} and records no export`, async () => {
      const before = await exportsRecorded();
      const response = await exportCsv(headers());
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({
        error: status === 401 ? "Unauthorized" : "Forbidden",
      });
      expect(await exportsRecorded()).toBe(before);
    });
  }

  it("is no longer served on the log collection", async () => {
    const response = await booted.request("/audit-events/export?format=csv", {
      headers: auth.admin,
    });
    expect(response.status).not.toBe(200);
  });
});

describe("an export holds only the events the caller may read", () => {
  const exportedRows = async (headers: Record<string, string>) => {
    const response = await exportCsv(headers);
    expect(response.status).toBe(200);
    const [header, ...rows] = (await response.text()).trimEnd().split("\n");
    expect(header).toBe(CSV_COLUMNS.join(","));
    return rows;
  };

  it("gives an editor holding the capability only the events their read right covers", async () => {
    const editorId = String(users.editor.id);
    const readable = (await auditEvents(booted.payload)).filter(
      (event) => event.actor?.docId === editorId
    );
    const rows = await exportedRows(auth.editor);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows).toHaveLength(readable.length);
    expect(rows.join("\n")).not.toContain("admin@example.com");
  });

  it("gives an admin every event and records the export", async () => {
    const before = await exportsRecorded();
    const all = await auditEvents(booted.payload);
    const rows = await exportedRows(auth.admin);
    expect(rows).toHaveLength(all.length);
    expect(await exportsRecorded()).toBe(before + 1);
  });

  it("refuses a search term over the cap without recording an export", async () => {
    const before = await exportsRecorded();
    const response = await booted.request(`/audit-log/export?search=${"a".repeat(201)}`, {
      headers: auth.admin,
    });
    expect(response.status).toBe(400);
    expect(await exportsRecorded()).toBe(before);
  });
});

describe("reading the log follows the policy only", () => {
  it("lets the admin read every event over REST", async () => {
    const response = await booted.request("/audit-events?limit=1", { headers: auth.admin });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { totalDocs: number }).totalDocs).toBeGreaterThan(0);
  });

  it("refuses a panel user and a user of another auth collection that the policy does not admit", async () => {
    for (const headers of [auth.viewer, auth.customer, {}]) {
      const response = await booted.request("/audit-events", { headers });
      expect(response.status).toBe(403);
    }
  });

  it("refuses to boot when the policy has no entry for the log", async () => {
    const { "audit-events": _log, ...collections } = policy.collections;
    const withoutLog = defineAccessPolicy({ ...policy, collections } as never);
    await expect(
      withAccessPolicy(
        withoutLog,
        buildConfig({
          secret: "x",
          db: sqliteAdapter({ client: { url: "file::memory:" } }),
          admin: { user: "users" },
          collections: [{ slug: "users", auth: true, fields: [] }],
          plugins: [auditLogPlugin({ access: policy.plugins["audit-log"] })],
        })
      )
    ).rejects.toThrow(/audit-events/u);
  });
});

describe("nobody writes the log over REST", () => {
  it("refuses create, update and delete even to the admin", async () => {
    const [event] = await auditEvents(booted.payload);
    const id = event?.id as number;
    const create = await booted.request(
      "/audit-events",
      json(
        { action: "doc.update", occurredAt: new Date().toISOString(), actor: { type: "user" } },
        auth.admin
      )
    );
    const update = await booted.request(
      `/audit-events/${id}`,
      json({ action: "doc.delete" }, auth.admin, "PATCH")
    );
    const remove = await booted.request(`/audit-events/${id}`, {
      method: "DELETE",
      headers: auth.admin,
    });
    expect([create.status, update.status, remove.status]).toEqual([403, 403, 403]);
    const [after] = await auditEvents(booted.payload);
    expect(after).toMatchObject({ id, action: event?.action });
  });
});

describe("failed logins", () => {
  const failLogin = (email: string, headers: Record<string, string> = {}) =>
    booted.request("/users/login", json({ email, password: "wrong-password-9" }, headers));

  it("never stores what was typed into the identifier field", async () => {
    await failLogin("my-secret-password-typed-as-email");
    const [event] = (await auditEvents(booted.payload, "auth.login_failed")).slice(-1);
    expect(event?.metadata).toMatchObject({
      reason: "invalid_credentials",
      identifierHash: expect.stringMatching(/^[0-9a-f]{32}$/u),
    });
    expect(JSON.stringify(event)).not.toContain("my-secret-password-typed-as-email");
    expect(JSON.stringify(event)).not.toContain("wrong-password-9");
  });

  it("takes the channel from who is signed in, not from a Referer naming the admin panel", async () => {
    await failLogin("viewer@example.com", { referer: "http://localhost/admin/login" });
    const [event] = (await auditEvents(booted.payload, "auth.login_failed")).slice(-1);
    expect(event?.via).toBe("rest");
  });

  it("records a bounded number of failed logins however many arrive", async () => {
    const before = (await auditEvents(booted.payload, "auth.login_failed")).length;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await failLogin(`flood-${attempt}@example.com`);
    }
    const recorded = (await auditEvents(booted.payload, "auth.login_failed")).length - before;
    expect(recorded).toBeLessThanOrEqual(30);
  });
});

describe("every write is recorded", () => {
  it("records an autosave of a draft, marked as autosave", async () => {
    const created = await booted.request(
      "/posts?draft=true",
      json({ title: "Draft" }, auth.editor)
    );
    const { doc } = (await created.json()) as { doc: { id: number } };
    const autosave = await booted.request(
      `/posts/${doc.id}?draft=true&autosave=true`,
      json({ title: "Draft, edited" }, auth.editor, "PATCH")
    );
    expect(autosave.status).toBe(200);
    const events = (await auditEvents(booted.payload)).filter(
      (event) => event.target?.slug === "posts" && event.target.docId === String(doc.id)
    );
    expect(events.at(-1)).toMatchObject({
      action: "doc.update",
      changes: ["title"],
      metadata: { autosave: true },
      actor: { docId: String(users.editor.id) },
    });
  });
});

describe("the database adapter", () => {
  const marker = (name: string) =>
    (booted.payload.db as unknown as Record<symbol, unknown>)[
      Symbol.for(`payload-plugin-audit-log.${name}`)
    ];

  it("records nothing for writes that bypass Payload's operations", async () => {
    const before = (await auditEvents(booted.payload)).length;
    const row = await booted.payload.db.create({ collection: "posts", data: { title: "Direct" } });
    await booted.payload.db.updateOne({
      collection: "posts",
      id: row.id,
      data: { title: "Again" },
    });
    await booted.payload.db.deleteOne({ collection: "posts", where: { id: { equals: row.id } } });
    expect((await auditEvents(booted.payload)).length).toBe(before);
  });

  it("defers audit writes in transactions to the commit and captures global reads", () => {
    expect(marker("deferToCommit")).toBeDefined();
    expect(marker("mainGlobalReadsCaptured")).toBe(true);
  });
});
