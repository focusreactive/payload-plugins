import { getPayload, type Payload } from "payload";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { schedulePublicationPlugin } from "../../src";
import { DEFAULT_QUEUE } from "../../src/constants";
import { runScheduledPublish, scheduledPublishRoute } from "../../src/next";
import { nextDueOf } from "../../src/nextDue";
import { type RunSettings, runSettingsOf } from "../../src/runSettings";
import type { SchedulingSystem } from "../../src/schedulingUser";
import { boot, type Booted, createUser, policy, requestOf, SECRET } from "../support/fixture";
import { cachedKeys, clearCache, revalidations } from "../support/nextCache";
import { pendingAfterTasks, runAfterTasks } from "../support/nextServer";

const timing = vi.hoisted(() => ({ deadlineMs: 3000, settleMs: 0 }));
const instance = vi.hoisted(() => ({ key: "" }));
const settle = vi.hoisted(() => ({
  gate: undefined as Promise<void> | undefined,
  open: (): void => undefined,
}));

vi.mock("next/cache.js", () => import("../support/nextCache"));
vi.mock("next/server.js", () => import("../support/nextServer"));

vi.mock("node:timers/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:timers/promises")>();
  return {
    ...actual,
    setTimeout: (delay?: number, value?: unknown, options?: object) =>
      settle.gate && delay === timing.settleMs
        ? settle.gate
        : actual.setTimeout(delay, value, options),
  };
});

vi.mock("../../src/constants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/constants")>();
  return {
    ...actual,
    get NEXT_DUE_DEADLINE_MS() {
      return timing.deadlineMs;
    },
    get INVALIDATION_SETTLE_MS() {
      return timing.settleMs;
    },
  };
});

vi.mock("payload", async (importOriginal) => {
  const actual = await importOriginal<typeof import("payload")>();
  return {
    ...actual,
    getPayload: vi.fn((options: Parameters<typeof actual.getPayload>[0]) =>
      actual.getPayload({ ...options, key: options.key ?? instance.key })
    ),
  };
});

let booted: Booted;
let payload: Payload;
let editor: number | string;
let route: (request: Request) => Promise<Response>;
let settings: RunSettings;
let computeNextDue: RunSettings["nextDue"];

const DAY = 86_400_000;

const call = (authorization?: string) =>
  route(
    new Request("http://localhost/api/scheduled-publish/run", {
      headers: authorization ? { authorization } : {},
    })
  );

const callWithSecret = () => call(`Bearer ${SECRET}`);

const bootsDuring = async (work: () => Promise<unknown>) => {
  const before = vi.mocked(getPayload).mock.calls.length;
  await work();
  return vi.mocked(getPayload).mock.calls.length - before;
};

const addJob = (data: Record<string, unknown>) =>
  payload.db.create({
    collection: "payload-jobs",
    data: {
      taskSlug: "schedulePublish",
      queue: DEFAULT_QUEUE,
      input: {},
      processing: false,
      hasError: false,
      ...data,
    },
  });

const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const draftPage = async () =>
  (await payload.create({ collection: "pages", data: { title: "Draft" }, draft: true })).id;

const statusOf = async (id: number | string) =>
  ((await payload.findByID({ collection: "pages", id, draft: false })) as { _status?: string })
    ._status;

const schedulePage = async (waitUntil?: string) => {
  const page = await draftPage();
  const job = await payload.jobs.queue({
    task: "schedulePublish",
    input: {
      type: "publish",
      doc: { relationTo: "pages", value: String(page) },
      user: { relationTo: "users", value: editor },
    },
    ...(waitUntil && { waitUntil: new Date(waitUntil) }),
  } as never);
  return { page, job: (job as { id: number | string }).id };
};

beforeAll(async () => {
  booted = await boot();
  instance.key = booted.key;
  payload = booted.payload;
  editor = (await createUser(payload, "users", "idle-editor@test.local", { roles: ["editor"] })).id;
  route = scheduledPublishRoute({ config: booted.config });
  settings = runSettingsOf(booted.config) as RunSettings;
  computeNextDue = settings.nextDue;
});

afterAll(async () => {
  await booted?.cleanup();
});

beforeEach(async () => {
  await payload.db.deleteMany({ collection: "payload-jobs", where: {} });
  await runAfterTasks();
  clearCache();
  settings.nextDue = computeNextDue;
  settings.secret = SECRET;
  timing.deadlineMs = 3000;
  timing.settleMs = 0;
  settle.gate = undefined;
  vi.restoreAllMocks();
});

describe("the next due time", () => {
  it("is empty without jobs", async () => {
    expect(await settings.nextDue(payload)).toBeNull();
  });

  it("is the earliest waiting job", async () => {
    const soon = inDays(1);
    await addJob({ waitUntil: inDays(2) });
    await addJob({ waitUntil: soon });
    expect(Date.parse((await settings.nextDue(payload)) ?? "")).toBe(Date.parse(soon));
  });

  it("is in the past for an overdue job", async () => {
    const overdue = inDays(-1);
    await addJob({ waitUntil: overdue });
    expect(Date.parse((await settings.nextDue(payload)) ?? "")).toBe(Date.parse(overdue));
  });

  it("is now for a job without a date, even when a dated job comes first", async () => {
    await addJob({ waitUntil: inDays(1) });
    await addJob({});
    expect(Date.parse((await settings.nextDue(payload)) ?? "")).toBeLessThanOrEqual(Date.now());
  });

  it("ignores completed, failed and running jobs", async () => {
    await addJob({ waitUntil: inDays(-1), completedAt: inDays(-1) });
    await addJob({ waitUntil: inDays(-1), hasError: true });
    await addJob({ processing: true });
    expect(await settings.nextDue(payload)).toBeNull();
  });

  it("ignores jobs of other queues", async () => {
    await addJob({ queue: "another-queue" });
    expect(await settings.nextDue(payload)).toBeNull();
  });

  it("is now for a job whose date cannot be read", async () => {
    const jobs = {
      count: () => Promise.resolve({ totalDocs: 0 }),
      find: () => Promise.resolve({ docs: [{ waitUntil: "not a date" }] }),
    };
    const system = (() => jobs) as unknown as SchedulingSystem;
    expect(Date.parse((await nextDueOf(system, payload, DEFAULT_QUEUE)) ?? "")).toBeLessThanOrEqual(
      Date.now()
    );
  });
});

describe("the run route", () => {
  it("refuses a caller without the secret before Payload starts", async () => {
    const boots = await bootsDuring(async () => {
      expect((await call()).status).toBe(401);
      expect((await call("Bearer wrong")).status).toBe(401);
      expect((await call(`Bearer ${SECRET.slice(0, -1)}x`)).status).toBe(401);
      expect((await call(SECRET)).status).toBe(401);
    });
    expect(boots).toBe(0);
    expect(cachedKeys()).toEqual([]);
  });

  it("answers idle calls from the cache without starting Payload", async () => {
    expect((await callWithSecret()).status).toBe(200);
    expect(cachedKeys()).toHaveLength(1);
    const boots = await bootsDuring(async () => {
      const response = await callWithSecret();
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true });
    });
    expect(boots).toBe(0);
  });

  it("stays idle while the next schedule is in the future", async () => {
    const { page } = await schedulePage(inDays(1));
    await runAfterTasks();
    await callWithSecret();
    expect(await bootsDuring(callWithSecret)).toBe(0);
    expect(await statusOf(page)).toBe("draft");
  });

  it("forgets the cached time when a schedule is added", async () => {
    await callWithSecret();
    expect(cachedKeys()).toHaveLength(1);
    await schedulePage(inDays(1));
    expect(pendingAfterTasks()).toBe(1);
    await runAfterTasks();
    expect(cachedKeys()).toEqual([]);
  });

  it("publishes a due schedule and forgets the cached time", async () => {
    await callWithSecret();
    const { page } = await schedulePage(inDays(-1));
    await runAfterTasks();
    expect((await callWithSecret()).status).toBe(200);
    expect(await statusOf(page)).toBe("published");
    await runAfterTasks();
    expect(cachedKeys()).toEqual([]);
  });

  it("forgets the cached time when a schedule is cancelled, and never publishes it", async () => {
    const { page, job } = await schedulePage(inDays(-1));
    await runAfterTasks();
    await payload.delete({
      collection: "payload-jobs",
      req: await requestOf(payload, "users", editor),
      where: { id: { equals: job } },
    } as never);
    expect(pendingAfterTasks()).toBe(1);
    await runAfterTasks();
    expect(await callWithSecret()).toHaveProperty("status", 200);
    expect(await statusOf(page)).toBe("draft");
  });

  it("runs the queue without caching when finding the next due time misses the deadline", async () => {
    const { page } = await schedulePage(inDays(-1));
    await runAfterTasks();
    timing.deadlineMs = 20;
    settings.nextDue = () => new Promise(() => {});
    expect((await callWithSecret()).status).toBe(200);
    expect(cachedKeys()).toEqual([]);
    expect(await statusOf(page)).toBe("published");
  });

  it("runs the queue silently when the next due time cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { page } = await schedulePage(inDays(-1));
    await runAfterTasks();
    settings.nextDue = () => Promise.reject(new Error("database unreachable"));
    expect((await callWithSecret()).status).toBe(200);
    expect(await statusOf(page)).toBe("published");
    expect(warn).not.toHaveBeenCalled();
  });

  it("answers 500 and logs when running the queue fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await schedulePage(inDays(-1));
    await runAfterTasks();
    vi.spyOn(payload.jobs, "run").mockRejectedValueOnce(new Error("runner failed"));
    const response = await callWithSecret();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Internal Server Error" });
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("clears a time cached during the settle delay, once, after the delay", async () => {
    settle.gate = new Promise<void>((resolve) => {
      settle.open = resolve;
    });
    timing.settleMs = 5000;
    const before = revalidations();
    await schedulePage(inDays(-1));
    const settling = runAfterTasks();
    settings.nextDue = () => Promise.resolve(null);
    await callWithSecret();
    expect(cachedKeys()).toHaveLength(1);
    expect(revalidations()).toBe(before);
    settle.open();
    await settling;
    expect(revalidations()).toBe(before + 1);
    expect(cachedKeys()).toEqual([]);
  });
});

describe("a run from a scheduler that nobody else can reach", () => {
  const run = () => runScheduledPublish({ config: booted.config });

  it("publishes a due schedule without a secret", async () => {
    settings.secret = "";
    const { page } = await schedulePage(inDays(-1));
    await runAfterTasks();
    await run();
    expect(await statusOf(page)).toBe("published");
  });

  it("does not start Payload while nothing is due", async () => {
    await run();
    expect(await bootsDuring(run)).toBe(0);
  });

  it("fails when running the queue fails, so the scheduler records a failed run", async () => {
    await schedulePage(inDays(-1));
    await runAfterTasks();
    vi.spyOn(payload.jobs, "run").mockRejectedValueOnce(new Error("runner failed"));
    await expect(run()).rejects.toThrow("runner failed");
  });

  it("fails when the config does not have the plugin", async () => {
    await expect(runScheduledPublish({ config: {} as never })).rejects.toThrow(
      "schedulePublicationPlugin"
    );
  });
});

describe("the cache lifetime option", () => {
  it.each([0, -1, 1.5, Number.NaN])("refuses %s", async (cacheLifetimeSeconds) => {
    const plugin = schedulePublicationPlugin({
      secret: SECRET,
      cacheLifetimeSeconds,
      access: policy.plugins["scheduled-publish"],
    });
    await expect(plugin({ admin: { user: "users" }, collections: [] } as never)).rejects.toThrow(
      "cacheLifetimeSeconds"
    );
  });
});

describe("the run route without a secret", () => {
  it("answers 404, as an unregistered endpoint", async () => {
    const withoutSecret = await boot("");
    try {
      const response = await scheduledPublishRoute({ config: withoutSecret.config })(
        new Request("http://localhost/api/scheduled-publish/run", {
          headers: { authorization: "Bearer " },
        })
      );
      expect(response.status).toBe(404);
    } finally {
      await withoutSecret.cleanup();
    }
  });
});
