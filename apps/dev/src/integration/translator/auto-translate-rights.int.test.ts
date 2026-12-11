import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import type { TranslatorGate } from "@focus-reactive/payload-plugin-translator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { buildTestCollections, gateLogCollection } from "./testCollections";

type Saver = { id: string | number; collection: "users"; email: string };

let ctx: TestPayload;
let writer: Saver;
let reviewer: Saver;
let outsider: Saver;

const emailOf: (req: { user?: unknown }) => string = (req) => {
  return (req.user as { email?: string } | null)?.email ?? "";
};

const collectionsAsked: Array<string | undefined> = [];

const may = (...emails: string[]): TranslatorGate => {
  return async ({ req }) => {
    collectionsAsked.push((req.user as { collection?: string } | null)?.collection);
    await req.payload.create({ collection: "gate-log" as "users", data: { gate: "ask" } as never });
    return emails.includes(emailOf(req));
  };
};

const newUser = async (email: string): Promise<Saver> => {
  const created = await ctx.payload.create({
    collection: "users",
    data: { email, password: "password-1234" } as never,
  });
  return { id: created.id, collection: "users", email };
};

const save = async (user: Saver, title: string, id?: string | number) => {
  const data = { title, _status: "published" } as never;
  if (id === undefined) {
    return ctx.payload.create({ collection: "docs" as "pages", locale: "en", user, data });
  }
  return ctx.payload.update({ collection: "docs" as "pages", id, locale: "en", user, data });
};

const runsOf = async (documentId: string | number) => {
  const { docs } = await ctx.payload.find({
    collection: "translator-runs" as "pages",
    pagination: false,
    where: { collectionId: { equals: String(documentId) } } as never,
  });
  return docs as unknown as Array<{ publishOnTranslation: boolean; requesterId: string | null }>;
};

beforeAll(async () => {
  ctx = await bootTestPayload({
    collections: [...buildTestCollections(), gateLogCollection],
    autoTranslate: { targets: ["de"] },
    runner: createPayloadJobsRunner({ autoRun: false }),
    access: { translate: may("writer@rights.test", "reviewer@rights.test") },
    documentAccess: {
      translateInBulk: () => true,
      manageJobs: () => true,
      publish: may("writer@rights.test"),
    },
  });
  writer = await newUser("writer@rights.test");
  reviewer = await newUser("reviewer@rights.test");
  outsider = await newUser("outsider@rights.test");
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("auto-translate asks the saver's rights", () => {
  it("queues a run that will publish when the saver may translate and publish", async () => {
    const doc = await save(writer, "Both rights");

    const runs = await runsOf(doc.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.publishOnTranslation).toBe(true);
    expect(runs[0]?.requesterId).toBe(String(writer.id));
  });

  it("queues a draft-only run when the saver may translate but not publish", async () => {
    const doc = await save(reviewer, "Translate only");

    const runs = await runsOf(doc.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.publishOnTranslation).toBe(false);
  });

  it("queues nothing for a saver the translate right refuses, and the save still succeeds", async () => {
    const doc = await save(outsider, "Refused");

    expect(doc.id).toBeDefined();
    expect(await runsOf(doc.id)).toHaveLength(0);
  });

  it("takes the publish back from a queued run when a saver who cannot publish saves next", async () => {
    const doc = await save(writer, "Writer first");
    expect((await runsOf(doc.id))[0]?.publishOnTranslation).toBe(true);

    await save(reviewer, "Reviewer second", doc.id);

    const runs = await runsOf(doc.id);
    expect(runs.map((run) => run.publishOnTranslation)).toEqual([false]);
  });

  it("names the saver's collection for a user that arrives without one, and a gate that writes does not stop the save", async () => {
    collectionsAsked.length = 0;

    const doc = await ctx.payload.create({
      collection: "docs" as "pages",
      locale: "en",
      user: { id: writer.id, email: writer.email } as never,
      data: { title: "Import bot", _status: "published" } as never,
    });

    expect(collectionsAsked.length).toBeGreaterThan(0);
    expect(new Set(collectionsAsked)).toEqual(new Set(["users"]));
    const runs = await runsOf(doc.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.requesterId).toBe(String(writer.id));
  });
});
