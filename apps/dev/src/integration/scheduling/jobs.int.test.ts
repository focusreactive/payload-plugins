import { handleEndpoints, type Payload, type Where } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";

const SECRET = "scheduling-jobs-secret";
const PASSWORD = "scheduling-jobs-password-1";

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let editor: { id: number | string };

const request = (path: string, init?: RequestInit) =>
  handleEndpoints({
    config: ctx.payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });

const runSchedules = () =>
  request("/scheduled-publish/run", { headers: { authorization: `Bearer ${SECRET}` } });

const jobsWhere = async (where: Where) =>
  (await ctx.payload.find({ collection: "payload-jobs", where, limit: 20, depth: 0 }))
    .docs as JobRow[];

interface JobRow {
  completedAt?: string | null;
  hasError?: boolean | null;
  error?: unknown;
  log?: { state: string; taskSlug: string }[] | null;
}

const outcomeOf = (job: JobRow) => ({
  completed: Boolean(job.completedAt),
  hasError: job.hasError,
  error: job.error ?? null,
  log: (job.log ?? []).map(({ state, taskSlug }) => `${taskSlug}:${state}`),
});

const publishedVersions = async (id: number | string) =>
  (
    await ctx.payload.findVersions({
      collection: "pages",
      where: { and: [{ parent: { equals: id } }, { "version._status": { equals: "published" } }] },
    })
  ).totalDocs;

const versionsOf = async (id: number | string) =>
  (await ctx.payload.findVersions({ collection: "pages", where: { parent: { equals: id } } }))
    .totalDocs;

beforeAll(async () => {
  Object.assign(process.env, { SCHEDULED_PUBLISH_SECRET: SECRET, TRANSLATOR_DRY_RUN: "1" });
  ctx = await bootDevAppPayload();
  editor = await ctx.payload.create({
    collection: "users",
    data: { email: "jobs-editor@dev.local", password: PASSWORD, roles: ["editor"] },
  });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("jobs of every plugin with scheduling mounted", () => {
  it("records a scheduled publish as completed and publishes the page once", async () => {
    const page = await ctx.payload.create({
      collection: "pages",
      data: { title: "Scheduled", slug: "scheduled" },
      draft: true,
    });
    const job = await ctx.payload.jobs.queue({
      task: "schedulePublish",
      input: {
        type: "publish",
        doc: { relationTo: "pages", value: String(page.id) },
        user: { relationTo: "users", value: editor.id },
      },
    });

    expect((await runSchedules()).status).toBe(200);
    expect((await runSchedules()).status).toBe(200);

    expect((await jobsWhere({ id: { equals: job.id } })).map(outcomeOf)).toEqual([
      { completed: true, hasError: false, error: null, log: ["schedulePublish:succeeded"] },
    ]);
    expect(await publishedVersions(page.id)).toBe(1);
  });

  it("records a translation job as completed and stores the translation once", async () => {
    const page = await ctx.payload.create({
      collection: "pages",
      data: { title: "Hello", slug: "hello" },
      locale: "en",
    });
    const login = await request("/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "jobs-editor@dev.local", password: PASSWORD }),
    });
    const { token } = (await login.json()) as { token: string };
    const enqueue = await request("/translator/enqueue", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `JWT ${token}` },
      body: JSON.stringify({
        source_lng: "en",
        target_lng: "de",
        collection_slug: "pages",
        collection_id: [String(page.id)],
        strategy: "overwrite",
        publish_on_translation: false,
      }),
    });
    expect(enqueue.status).toBe(200);
    const versionsBefore = await versionsOf(page.id);

    await ctx.payload.jobs.run({ queue: "translations" });
    const versionsAfterRun = await versionsOf(page.id);
    expect(await ctx.payload.jobs.run({ queue: "translations" })).toMatchObject({
      noJobsRemaining: true,
    });

    expect((await jobsWhere({ queue: { equals: "translations" } })).map(outcomeOf)).toEqual([
      {
        completed: true,
        hasError: false,
        error: null,
        log: ["translate_document:succeeded"],
      },
    ]);
    const translated = await ctx.payload.findByID({
      collection: "pages",
      id: page.id,
      locale: "de",
      draft: true,
      fallbackLocale: false,
    });
    expect(translated.title).toBe("de:Hello");
    expect(versionsAfterRun - versionsBefore).toBe(1);
    expect(await versionsOf(page.id)).toBe(versionsAfterRun);
  });
});
