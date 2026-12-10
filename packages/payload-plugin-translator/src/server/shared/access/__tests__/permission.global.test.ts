import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

import { evaluatorsDouble } from "./fixtures/evaluatorsDouble.js";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  docAccessOperation: vi.fn(),
  docAccessOperationGlobal: vi.fn(),
  createLocalReq: vi.fn(),
}));

const mocked = async () => {
  const payloadModule = await import("payload");
  return {
    collection: payloadModule.docAccessOperation as unknown as ReturnType<typeof vi.fn>,
    global: payloadModule.docAccessOperationGlobal as unknown as ReturnType<typeof vi.fn>,
    request: payloadModule.createLocalReq as unknown as ReturnType<typeof vi.fn>,
  };
};

const { mayWrite, mayInitiate } = await import("../permission.js");

const payload = {
  collections: { header: { config: { slug: "header" } } },
  globals: { config: [{ slug: "header" }] },
} as unknown as Payload;

const USER = { collection: "users", id: "anna" };
const COLLECTION_HEADER = { kind: "collection", collection: "header", id: "a" } as const;
const GLOBAL_HEADER = { kind: "global", global: "header" } as const;

const write = (document: typeof COLLECTION_HEADER | typeof GLOBAL_HEADER) =>
  mayWrite({ payload, document, data: { t: 1 }, targetLocale: "de", scope: {}, user: USER });

const initiate = (document: typeof COLLECTION_HEADER | typeof GLOBAL_HEADER) =>
  mayInitiate({ payload, document, user: USER });

describe("permission — the address kind picks the rule, not the slug", () => {
  let double: ReturnType<typeof evaluatorsDouble>;

  const wire = async (answers: Parameters<typeof evaluatorsDouble>[0]) => {
    double = evaluatorsDouble(answers);
    const { collection, global, request } = await mocked();
    collection.mockImplementation(double.collection);
    global.mockImplementation(double.global);
    request.mockImplementation(async () => ({ context: {} }));
  };

  beforeEach(() => vi.clearAllMocks());

  it("may write the collection `header` it may update, and not the global `header` it may not", async () => {
    await wire({ collections: { header: { update: true } }, globals: { header: {} } });

    expect(await write(COLLECTION_HEADER)).toBe(true);
    expect(await write(GLOBAL_HEADER)).toBe(false);
  });

  it("may write the global `header` it may update, and not the collection `header` it may not", async () => {
    await wire({ collections: { header: {} }, globals: { header: { update: true } } });

    expect(await write(COLLECTION_HEADER)).toBe(false);
    expect(await write(GLOBAL_HEADER)).toBe(true);
  });

  it("may initiate on a global only when it may read and update that global", async () => {
    await wire({
      collections: { header: { read: true, update: true } },
      globals: { header: { read: true } },
    });

    expect(await initiate(COLLECTION_HEADER)).toBe(true);
    expect(await initiate(GLOBAL_HEADER)).toBe(false);
  });

  it("asks the global evaluator with no id, and never the collection evaluator, for a global", async () => {
    await wire({ globals: { header: { read: true, update: true } } });

    await initiate(GLOBAL_HEADER);
    await write(GLOBAL_HEADER);

    expect(double.asked.every((entry) => entry.kind === "global")).toBe(true);
    expect(double.asked.every((entry) => !("id" in entry.args))).toBe(true);
  });

  it("reads Payload's grant shapes the same for a global as for a collection", async () => {
    const { global, request } = await mocked();
    request.mockImplementation(async () => ({ context: {} }));
    global.mockResolvedValue({ update: { permission: true } });
    expect(await write(GLOBAL_HEADER)).toBe(true);

    global.mockResolvedValue({ fields: { t: true } });
    expect(await write(GLOBAL_HEADER)).toBe(false);
  });
});
