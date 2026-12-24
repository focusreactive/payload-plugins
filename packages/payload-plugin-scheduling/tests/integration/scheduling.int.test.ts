import { getPayload, type Payload } from "payload";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { boot, type Booted, createUser, login, requestOf, SECRET } from "../support/fixture";

const RUN = "/scheduled-publish/run";

let booted: Booted;
let payload: Payload;
let ids: Record<"admin" | "editor" | "viewer" | "customer", number | string>;

const bearer = (secret: string) => ({ headers: { authorization: `Bearer ${secret}` } });

const run = () => booted.request(RUN, bearer(SECRET));

const draftPage = async () =>
  (await payload.create({ collection: "pages", data: { title: "Draft" }, draft: true })).id;

const statusOf = async (id: number | string) =>
  (await payload.findByID({ collection: "pages", id, draft: false })) as { _status?: string };

const user = (who: keyof typeof ids) => ({
  relationTo: who === "customer" ? "customers" : "users",
  value: ids[who],
});

const schedule = (input: Record<string, unknown>) =>
  payload.jobs.queue({ task: "schedulePublish", input } as never);

const schedulePage = async (who?: keyof typeof ids) => {
  const page = await draftPage();
  await schedule({
    type: "publish",
    doc: { relationTo: "pages", value: String(page) },
    ...(who && { user: user(who) }),
  });
  return page;
};

beforeAll(async () => {
  booted = await boot();
  payload = booted.payload;
  ids = {
    admin: (await createUser(payload, "users", "admin@test.local", { roles: ["admin"] })).id,
    editor: (await createUser(payload, "users", "editor@test.local", { roles: ["editor"] })).id,
    viewer: (await createUser(payload, "users", "viewer@test.local", { roles: ["viewer"] })).id,
    customer: (await createUser(payload, "customers", "customer@test.local")).id,
  };
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("the run endpoint", () => {
  it("refuses a caller without the secret", async () => {
    expect((await booted.request(RUN)).status).toBe(401);
    expect((await booted.request(RUN, bearer("wrong"))).status).toBe(401);
    expect((await booted.request(RUN, bearer(`${SECRET.slice(0, -1)}x`))).status).toBe(401);
  });

  it("refuses a signed-in admin or customer who sends no secret", async () => {
    const admin = await login(booted, "users", "admin@test.local");
    const customer = await login(booted, "customers", "customer@test.local");
    expect((await booted.request(RUN, { headers: admin })).status).toBe(401);
    expect((await booted.request(RUN, { headers: customer })).status).toBe(401);
  });

  it("publishes a due schedule of an editor when the cron sends the secret", async () => {
    const page = await schedulePage("editor");
    const response = await run();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect((await statusOf(page))._status).toBe("published");
  });
});

describe("scheduling", () => {
  it("refuses a schedule that names no user, so nothing is published with access off", async () => {
    await expect(schedulePage()).rejects.toThrow();
    const page = await draftPage();
    await payload
      .create({
        collection: "payload-jobs",
        data: {
          taskSlug: "schedulePublish",
          input: { type: "publish", doc: { relationTo: "pages", value: String(page) } },
        },
      } as never)
      .catch(() => null);
    await run();
    expect((await statusOf(page))._status).toBe("draft");
  });

  it("refuses a schedule of a user of another auth collection", async () => {
    await expect(schedulePage("customer")).rejects.toThrow();
  });

  it("refuses a schedule of a user who may not publish the document", async () => {
    await expect(schedulePage("viewer")).rejects.toThrow();
  });

  it("refuses a schedule of a global the user may not update, and runs one of a user who may", async () => {
    await expect(
      schedule({ type: "publish", global: "settings", user: user("editor") })
    ).rejects.toThrow();
    await payload.updateGlobal({ slug: "settings", data: { name: "Draft" }, draft: true });
    await schedule({ type: "publish", global: "settings", user: user("admin") });
    await run();
    const settings = (await payload.findGlobal({ slug: "settings", draft: false })) as {
      _status?: string;
    };
    expect(settings._status).toBe("published");
  });
});

describe("running a schedule", () => {
  const scheduleThenChange = async (change: (id: number | string) => Promise<unknown>) => {
    const scheduler = await createUser(payload, "users", `scheduler-${Date.now()}@test.local`, {
      roles: ["editor"],
    });
    const page = await draftPage();
    await schedule({
      type: "publish",
      doc: { relationTo: "pages", value: String(page) },
      user: { relationTo: "users", value: scheduler.id },
    });
    await change(scheduler.id);
    await run();
    return (await statusOf(page))._status;
  };

  const updateUser = (id: number | string, data: Record<string, unknown>) =>
    payload.update({ collection: "users", id, data, overrideAccess: true });

  it("does not publish when the user who scheduled it may no longer open the admin", async () => {
    expect(await scheduleThenChange((id) => updateUser(id, { suspended: true }))).toBe("draft");
  });

  it("does not publish when the user who scheduled it lost the right to publish", async () => {
    expect(await scheduleThenChange((id) => updateUser(id, { roles: ["viewer"] }))).toBe("draft");
  });

  it("does not publish when the user who scheduled it was deleted", async () => {
    expect(
      await scheduleThenChange((id) =>
        payload.delete({ collection: "users", id, overrideAccess: true })
      )
    ).toBe("draft");
  });
});

describe("cancelling a schedule", () => {
  const pendingSchedule = async () => {
    const page = await draftPage();
    const job = await schedule({
      type: "publish",
      doc: { relationTo: "pages", value: String(page) },
      user: user("editor"),
    });
    return (job as { id: number | string }).id;
  };

  const cancelAs = async (who: "admin" | "viewer", id: number | string) =>
    payload.delete({
      collection: "payload-jobs",
      req: await requestOf(payload, "users", ids[who]),
      where: { and: [{ id: { equals: id } }, { taskSlug: { equals: "schedulePublish" } }] },
    } as never);

  const exists = async (id: number | string) =>
    (await payload.count({ collection: "payload-jobs", where: { id: { equals: id } } } as never))
      .totalDocs === 1;

  it("refuses a user who may not publish the scheduled document", async () => {
    const id = await pendingSchedule();
    await cancelAs("viewer", id).catch(() => null);
    expect(await exists(id)).toBe(true);
  });

  it("lets a user who may publish the document cancel it", async () => {
    const id = await pendingSchedule();
    await cancelAs("admin", id);
    expect(await exists(id)).toBe(false);
  });

  it("creates no empty schedule when Payload queues one right after a cancel", async () => {
    const id = await pendingSchedule();
    const before = await payload.count({ collection: "payload-jobs" } as never);
    await cancelAs("admin", id);
    await expect(
      payload.jobs.queue({
        task: "schedulePublish",
        input: {
          type: undefined,
          doc: undefined,
          global: undefined,
          locale: undefined,
          timezone: undefined,
          user: user("admin"),
        },
        waitUntil: undefined,
      } as never)
    ).resolves.toBeUndefined();
    expect((await payload.count({ collection: "payload-jobs" } as never)).totalDocs).toBe(
      before.totalDocs - 1
    );
  });

  it("leaves the cached time alone when a finished schedule is deleted", async () => {
    const id = await pendingSchedule();
    await payload.update({
      collection: "payload-jobs",
      id,
      data: { completedAt: new Date().toISOString() },
      overrideAccess: true,
    } as never);
    const warn = vi.spyOn(payload.logger, "warn");
    try {
      await payload.delete({ collection: "payload-jobs", id, overrideAccess: true } as never);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("clears the cached time when a pending schedule is deleted", async () => {
    const id = await pendingSchedule();
    const warn = vi.spyOn(payload.logger, "warn");
    try {
      await cancelAs("admin", id);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("Could not defer clearing"));
    } finally {
      warn.mockRestore();
    }
  });

  it("still refuses a schedule whose document is not a reference", async () => {
    await expect(
      schedule({ type: "publish", doc: "pages", user: user("admin") })
    ).rejects.toThrow();
  });

  it("is closed over REST, even for an admin", async () => {
    const admin = await login(booted, "users", "admin@test.local");
    const response = await booted.request("/payload-jobs", {
      method: "POST",
      headers: { ...admin, "content-type": "application/json" },
      body: JSON.stringify({ taskSlug: "schedulePublish", input: {} }),
    });
    expect(response.status).toBe(403);
  });
});

describe("a config started twice", () => {
  it("guards the jobs once", async () => {
    const hooks = payload.collections["payload-jobs"]?.config.hooks;
    const task = payload.config.jobs.tasks?.find(({ slug }) => slug === "schedulePublish");
    const counts = [hooks?.beforeDelete?.length, hooks?.afterDelete?.length];
    const handler = task?.handler;
    const second = await getPayload({ config: booted.config, key: `${booted.key}-second` });
    try {
      expect([hooks?.beforeDelete?.length, hooks?.afterDelete?.length]).toEqual(counts);
      expect(task?.handler).toBe(handler);
      await expect(
        second.jobs.queue({
          task: "schedulePublish",
          input: {
            type: "publish",
            doc: { relationTo: "pages", value: "1" },
            user: user("viewer"),
          },
        } as never)
      ).rejects.toThrow();
    } finally {
      await second.db.destroy?.();
    }
  });
});

describe("without a secret", () => {
  it("does not register the run endpoint", async () => {
    const withoutSecret = await boot("");
    try {
      expect(withoutSecret.payload.config.endpoints.some(({ path }) => path === RUN)).toBe(false);
    } finally {
      await withoutSecret.cleanup();
    }
  });
});
