import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Gate } from "@focus-reactive/payload-plugin-guard";
import type { Payload } from "payload";

import { readFailureReason } from "../../../../core/domain/translation-providers/failureReason.js";
import type { TranslatorAccess } from "../../../shared/access/index.js";
import type { Acting } from "../../../shared/payload/acting.js";
import { asRequester } from "../../../shared/payload/RequestScope.shapes.js";
import { PermissionCheckFailed } from "../PermissionCheckFailed.js";
import { RequesterMissing } from "../RequesterMissing.js";
import { TranslationRefused } from "../TranslationRefused.js";

const { evaluator, requestBuilder, lookup, principal } = vi.hoisted(() => ({
  evaluator: vi.fn(),
  requestBuilder: vi.fn(),
  lookup: vi.fn(),
  principal: vi.fn(),
}));

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  docAccessOperation: evaluator,
  createLocalReq: requestBuilder,
}));

vi.mock("@focus-reactive/payload-plugin-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@focus-reactive/payload-plugin-guard")>()),
  system: () => ({ findByID: lookup }),
  project: (value: unknown, map: (v: unknown) => unknown) => map(value),
  principalOf: principal,
}));

const { mayWrite, rebuildRequester } = await import("../translationPermission.js");

const payload = {
  config: { admin: { user: "users" } },
  collections: {
    posts: { config: { slug: "posts" } },
    users: { config: { slug: "users", auth: { depth: 3 } } },
  },
} as unknown as Payload;

const allow = (async () => true) as unknown as Gate;
const deny = (async () => false) as unknown as Gate;
const access = (over: Partial<TranslatorAccess> = {}): TranslatorAccess => ({
  translate: allow,
  translateInBulk: deny,
  publish: allow,
  manageJobs: deny,
  ...over,
});

const ANNA = { requester: asRequester("anna", "users"), transactionID: "tx-1" };

const acting = { req: vi.fn(async () => ({ payload })) } as unknown as Acting;
const ask = () =>
  mayWrite({ acting, collection: "posts" as never, id: "d1", data: { title: "t" }, locale: "de" });

describe("mayWrite - reading Payload's permission shape", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["every operation refused", {}],
    ["every operation refused, versioned", { readVersions: true }],
    ["update refused, though a field still grants it", { fields: { title: true } }],
  ])("refuses when the collection does not grant update - %s", async (_case, permissions) => {
    evaluator.mockResolvedValue(permissions);

    expect(await ask()).toBe(false);
  });

  it("allows when the collection grants update", async () => {
    evaluator.mockResolvedValue({ update: true, fields: true });

    expect(await ask()).toBe(true);
  });

  it("reads a resolved where-query grant as a grant", async () => {
    evaluator.mockResolvedValue({
      update: { permission: true, where: { tenant: { equals: "t1" } } },
      fields: true,
    });

    expect(await ask()).toBe(true);
  });

  it("asks about the locale being written", async () => {
    evaluator.mockResolvedValue({ update: true });

    await ask();

    expect(acting.req).toHaveBeenCalledWith("de");
  });

  it("surfaces an access rule that throws, because the caller's save is already gone", async () => {
    evaluator.mockRejectedValue(new TypeError("Cannot read properties of null"));

    const error = await ask().catch((e: Error) => e);

    expect(error).toBeInstanceOf(PermissionCheckFailed);
    expect((error as PermissionCheckFailed).mustPropagate).toBe(true);
    expect(readFailureReason((error as Error).message)).toBe("permission-check-failed");
  });
});

describe("rebuildRequester - the stored requester, with today's rights", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lookup.mockResolvedValue({ id: "anna", email: "anna@test" });
    principal.mockResolvedValue({ kind: "panel" });
    requestBuilder.mockImplementation(async (args: { req: object; user?: unknown }) => ({
      ...args.req,
      user: args.user,
      payload,
    }));
  });

  it("refuses a job that names nobody instead of writing with access off", async () => {
    const error = await rebuildRequester(payload, {}, access(), false).catch((e: Error) => e);

    expect(error).toBeInstanceOf(RequesterMissing);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("refuses a requester from another auth collection", async () => {
    const scope = { requester: asRequester("anna", "customers") };

    await expect(rebuildRequester(payload, scope, access(), false)).rejects.toBeInstanceOf(
      RequesterMissing
    );
    expect(lookup).not.toHaveBeenCalled();
  });

  it("refuses a requester who no longer exists", async () => {
    lookup.mockRejectedValue(new Error("not found"));

    const error = await rebuildRequester(payload, ANNA, access(), false).catch((e: Error) => e);

    expect(error).toBeInstanceOf(RequesterMissing);
    expect((error as RequesterMissing).mustPropagate).toBe(false);
    expect(readFailureReason((error as Error).message)).toBe("requester-missing");
  });

  it("loads the requester at the depth Payload authenticates at", async () => {
    await rebuildRequester(payload, ANNA, access(), false);

    expect(lookup).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "users", id: "anna", depth: 3 })
    );
  });

  it("refuses a requester who has since lost the translate capability", async () => {
    await expect(
      rebuildRequester(payload, ANNA, access({ translate: deny }), false)
    ).rejects.toBeInstanceOf(TranslationRefused);
  });

  it("refuses a publishing job whose requester has since lost the publish capability", async () => {
    await expect(
      rebuildRequester(payload, ANNA, access({ publish: deny }), true)
    ).rejects.toBeInstanceOf(TranslationRefused);
    await expect(
      rebuildRequester(payload, ANNA, access({ publish: deny }), false)
    ).resolves.toBeDefined();
  });

  it("refuses a requester who is no longer a panel user", async () => {
    principal.mockResolvedValue({ kind: "user" });

    await expect(rebuildRequester(payload, ANNA, access(), false)).rejects.toBeInstanceOf(
      TranslationRefused
    );
  });

  it("acts on the caller's transaction as the requester", async () => {
    const rebuilt = await rebuildRequester(payload, ANNA, access(), false);
    const req = (await rebuilt.req("de")) as unknown as {
      transactionID?: string;
      user: { id: string; collection: string };
    };

    expect(req.transactionID).toBe("tx-1");
    expect(req.user).toMatchObject({ id: "anna", collection: "users" });
    expect(requestBuilder).toHaveBeenLastCalledWith(
      expect.objectContaining({ locale: "de" }),
      payload
    );
  });
});
