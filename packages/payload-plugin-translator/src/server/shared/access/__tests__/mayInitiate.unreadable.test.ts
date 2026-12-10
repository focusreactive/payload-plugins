import { describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

// `createLocalReq` is the only stub: a real one wants a whole sanitized config. Payload's evaluator runs for real.
vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  createLocalReq: vi.fn(),
}));

const { mayInitiate } = await import("../permission.js");

const requestBuilder = async () =>
  (await import("payload")).createLocalReq as unknown as ReturnType<typeof vi.fn>;

const ANNA = { collection: "users", id: "anna" };

async function askWith(access: { read: () => boolean; update: () => boolean }): Promise<boolean> {
  const payload = {
    collections: { posts: { config: { slug: "posts", access, fields: [] } } },
    findByID: vi.fn().mockResolvedValue({ id: "d1" }),
    logger: { error: () => {} },
  } as unknown as Payload;

  (await requestBuilder()).mockImplementation(async () => ({
    headers: new Headers(),
    i18n: { t: () => "" },
    t: () => "",
    context: {},
    payload,
    user: ANNA,
  }));

  return await mayInitiate({
    payload,
    document: { kind: "collection", collection: "posts", id: "d1" },
    user: ANNA,
  });
}

describe("mayInitiate — a document the caller may change but not read", () => {
  it("refuses it", async () => {
    await expect(askWith({ read: () => false, update: () => true })).resolves.toBe(false);
  });

  it("allows a document the caller may both read and change", async () => {
    await expect(askWith({ read: () => true, update: () => true })).resolves.toBe(true);
  });

  it("refuses a document the caller may read but not change", async () => {
    await expect(askWith({ read: () => true, update: () => false })).resolves.toBe(false);
  });
});
