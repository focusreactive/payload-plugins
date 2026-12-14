import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildEvent,
  logAuditEvent,
  recordAuditEvent,
  writeAuditEvent,
} from "../../src/core/writeEvent";
import { guardedConfig } from "../helpers/fakeRequest";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  createLocalReq: async (_options: unknown, payload: unknown) => ({ context: {}, payload }),
}));

const SETTINGS = { slug: "audit-events", recordIpAndUserAgent: true };

describe("buildEvent", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fills actor, via, request id and timestamp from req", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-04T10:00:00.000Z"));
    const req = {
      context: {} as Record<string, unknown>,
      user: { id: 3, collection: "users", email: "u@example.com" },
      payloadAPI: "REST",
      headers: new Headers({ referer: "https://example.com/admin" }),
      locale: "en",
    };
    const e = buildEvent(
      req,
      {
        action: "doc.update",
        target: { kind: "collection", slug: "posts", docId: "9" },
        changes: ["title"],
      },
      ["en"]
    );
    expect(e).toMatchObject({
      occurredAt: "2026-11-04T10:00:00.000Z",
      action: "doc.update",
      status: "success",
      actor: { type: "user", docId: "3", label: "u@example.com", source: "auth" },
      via: "admin",
      target: { kind: "collection", slug: "posts", docId: "9", locale: "en" },
      changes: ["title"],
    });
    expect(e.requestId).toBe(req.context.__auditRequestId);
  });

  it("takes the timestamp of the operation the event records when there is one", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-04T10:00:05.000Z"));
    const e = buildEvent(
      { context: {}, payloadAPI: "local" },
      {
        action: "doc.create",
        target: { kind: "collection", slug: "posts", docId: "9" },
        occurredAt: "2026-11-04T10:00:00.000Z",
      },
      []
    );
    expect(e.occurredAt).toBe("2026-11-04T10:00:00.000Z");
  });

  const targetOf = (requestLocale: unknown, targetLocale?: string) =>
    buildEvent(
      { context: {}, payloadAPI: "local", locale: requestLocale },
      {
        action: "doc.update",
        target: { kind: "collection", slug: "posts", docId: "9", locale: targetLocale },
      },
      ["en", "de"]
    ).target;

  it("keeps a locale of the project, from the target or else from the request", () => {
    expect(targetOf("en").locale).toBe("en");
    expect(targetOf("en", "de").locale).toBe("de");
    expect(targetOf("all").locale).toBe("all");
  });

  it("records no locale when the target or the request names one the project does not have", () => {
    expect(targetOf("xx")).not.toHaveProperty("locale");
    expect(targetOf("\u0000")).not.toHaveProperty("locale");
    expect(targetOf("en", "xx")).not.toHaveProperty("locale");
    expect(targetOf(undefined, "\u0000")).not.toHaveProperty("locale");
  });
});

describe("writeAuditEvent", () => {
  it("inserts through the adapter in the caller's transaction", async () => {
    const create = vi.fn().mockResolvedValue({});
    const payload = { db: { create }, config: guardedConfig() };
    const req = { context: {}, payload };
    const event = {
      occurredAt: "t",
      action: "doc.delete" as const,
      status: "success" as const,
      actor: { type: "system" as const, source: "inferred" as const },
      via: "local" as const,
      target: { kind: "collection" as const, slug: "posts", docId: "1" },
    };
    await writeAuditEvent(payload as never, "audit-events", event, req as never);
    expect(create).toHaveBeenCalledWith({
      collection: "audit-events",
      data: event,
      req,
      returning: false,
    });
  });
});

describe("recordAuditEvent", () => {
  it("writes text without the NUL characters a database refuses", async () => {
    const create = vi.fn().mockResolvedValue({});
    const req = {
      context: {},
      payloadAPI: "REST",
      payload: { db: { create }, config: guardedConfig() },
    };
    await recordAuditEvent(req as never, SETTINGS, {
      action: "doc.update",
      target: { kind: "collection", slug: "posts", docId: "9\u0000", label: "Pri\u0000cing" },
      changes: ["ti\u0000tle"],
      metadata: { note: "a\u0000b" },
    });
    expect(create.mock.calls[0]?.[0].data).toMatchObject({
      target: { kind: "collection", slug: "posts", docId: "9", label: "Pricing" },
      changes: ["title"],
      metadata: { note: "ab" },
    });
  });

  it("logs and skips an event that cannot be built instead of throwing", async () => {
    const create = vi.fn();
    const error = vi.fn();
    const req = Object.defineProperty(
      {
        context: {},
        payloadAPI: "REST",
        payload: { db: { create }, logger: { error }, config: guardedConfig() },
      },
      "headers",
      {
        get() {
          throw new Error("broken req");
        },
      }
    );
    await expect(
      recordAuditEvent(req as never, SETTINGS, {
        action: "doc.update",
        target: { kind: "collection", slug: "posts" },
      })
    ).resolves.toBeUndefined();
    expect(create).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
  });
});

const browser = () =>
  new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "user-agent": "Mozilla/5.0" });

describe("recordAuditEvent client", () => {
  const recordWith = async (recordIpAndUserAgent: boolean, headers?: Headers) => {
    const create = vi.fn().mockResolvedValue({});
    const payload = { db: { create }, config: guardedConfig() };
    const req = { context: {}, payloadAPI: "REST", headers, payload };
    await recordAuditEvent(
      req as never,
      { slug: "audit-events", recordIpAndUserAgent },
      {
        action: "doc.update",
        target: { kind: "collection", slug: "posts", docId: "1" },
      }
    );
    return create.mock.calls[0]?.[0].data;
  };

  it("stores the client IP and User-Agent of the request", async () => {
    expect(await recordWith(true, browser())).toMatchObject({
      ip: "203.0.113.7",
      userAgent: "Mozilla/5.0",
    });
  });

  it("stores null for both when the request has no headers", async () => {
    expect(await recordWith(true)).toMatchObject({ ip: null, userAgent: null });
  });

  it("stores neither when recordIpAndUserAgent is off", async () => {
    const data = await recordWith(false, browser());
    expect(data).not.toHaveProperty("ip");
    expect(data).not.toHaveProperty("userAgent");
  });
});

describe("logAuditEvent", () => {
  const payloadWith = (custom: Record<string, unknown> | undefined) => {
    const create = vi.fn().mockResolvedValue({});
    const guarded = guardedConfig().custom;
    return {
      create,
      payload: { db: { create }, config: { custom: { ...custom, ...guarded } } } as never,
    };
  };
  const args = {
    action: "auth.login" as const,
    target: { kind: "auth" as const, slug: "users" },
  };

  it("writes to the slug from the plugin config", async () => {
    const { create, payload } = payloadWith({ auditLog: { slug: "my-log" } });
    await logAuditEvent(payload, args);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ collection: "my-log" }));
  });

  it("always writes to the plugin's collection, whatever the caller passes", async () => {
    const { create, payload } = payloadWith({ auditLog: { slug: "my-log" } });
    await logAuditEvent(payload, { ...args, slug: "users" } as never);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ collection: "my-log" }));
  });

  it("stores the client of the given headers, or of the given req", async () => {
    const settings = { auditLog: { slug: "my-log", recordIpAndUserAgent: true } };
    const fromHeaders = payloadWith(settings);
    await logAuditEvent(fromHeaders.payload, {
      ...args,
      headers: new Headers({ "x-real-ip": "198.51.100.4", "user-agent": "curl/8" }),
    });
    expect(fromHeaders.create.mock.calls[0]?.[0].data).toMatchObject({
      ip: "198.51.100.4",
      userAgent: "curl/8",
    });
    const fromReq = payloadWith(settings);
    const req = {
      context: {},
      headers: new Headers({ "user-agent": "Safari" }),
      payload: fromReq.payload,
    };
    await logAuditEvent(fromReq.payload, { ...args, req: req as never });
    expect(fromReq.create.mock.calls[0]?.[0].data).toMatchObject({
      ip: null,
      userAgent: "Safari",
    });
  });

  it("stores no client when recordIpAndUserAgent is off", async () => {
    const { create, payload } = payloadWith({
      auditLog: { slug: "my-log", recordIpAndUserAgent: false },
    });
    await logAuditEvent(payload, { ...args, headers: new Headers({ "user-agent": "curl/8" }) });
    expect(create.mock.calls[0]?.[0].data).not.toHaveProperty("userAgent");
  });

  it("does nothing when the plugin is not installed or disabled", async () => {
    const missing = payloadWith(undefined);
    await logAuditEvent(missing.payload, args);
    expect(missing.create).not.toHaveBeenCalled();
  });
});
