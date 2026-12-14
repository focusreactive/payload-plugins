import { type CollectionConfig, type Payload, type PayloadRequest, createLocalReq } from "payload";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type VeRowOperation,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../src/shared/protocol";

import { withoutMarker } from "../../src/shared/stegaText";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

type Row = Record<string, unknown> & { id: string };

type Answer = { status: number; body: Record<string, unknown> };

const SITES = "sites";

const sites: CollectionConfig = {
  slug: SITES,
  fields: [{ name: "lines", type: "array", fields: [{ name: "label", type: "text" }] }],
  versions: { drafts: true },
};

describe("a restore token on a document without an open form", () => {
  let payload: Payload;
  let editor: Headers;
  let siteId: string;

  const post = async (path: string, body: unknown): Promise<Answer> => {
    const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
    const { user } = await payload.auth({ headers: editor });
    const sent = new Headers(editor);
    sent.set("Content-Type", "application/json");
    const req = await createLocalReq(
      { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, JSON.stringify(body));
    const response = (await endpoint!.handler(req)) as Response;
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
  };

  const field = () => ({
    collectionSlug: SITES,
    docId: siteId,
    kind: "collection",
    locale: "en",
    path: "lines",
  });

  const rowsKnown = async (): Promise<string[]> => {
    const { body } = await post(VE_ROW_OPTIONS_PATH, field());
    return (body.options as { rowIds: string[] } | null)?.rowIds ?? [];
  };

  const operate = async (operation: VeRowOperation, extra: object = {}) =>
    post(VE_ROW_OPERATION_PATH, { ...field(), base: await rowsKnown(), ...extra, operation });

  const lines = async (): Promise<Row[]> => {
    const read = await payload.findByID({
      collection: SITES as never,
      depth: 0,
      draft: true,
      id: siteId,
    });
    return (read as unknown as { lines: Row[] }).lines;
  };

  const labelsOf = (rows: readonly Row[]) => rows.map(({ label }) => withoutMarker(String(label)));

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [sites],
      name: "restore-once",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    editor = await signIn(payload, EDITOR);
  }, START_TIMEOUT_MS);

  beforeEach(async () => {
    const site = await payload.create({
      collection: SITES as never,
      data: {
        _status: "published",
        lines: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ],
      } as never,
    });
    siteId = String(site.id);
  });

  afterEach(async () => {
    await payload.delete({ collection: SITES as never, id: siteId });
  });

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("puts the row back once, and is refused as changed elsewhere for a row removed again after it was edited", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const token = String(removed.body.restoreToken);
    expect((await operate({ token, type: "restore" })).body).toMatchObject({ ok: true });
    await payload.update({
      collection: SITES as never,
      data: {
        lines: [
          { id: "a", label: "A" },
          { id: "b", label: "Edited since" },
        ],
      } as never,
      draft: true,
      id: siteId,
    });
    await operate({ rowId: "b", type: "remove" });

    const again = await operate({ token, type: "restore" });

    expect(again.status).toBe(412);
    expect(again.body).toMatchObject({ ok: false, reason: "changed" });
    expect(labelsOf(await lines())).toEqual(["A"]);
  });

  it("still puts back the row of the later removal with the token that removal answered", async () => {
    const first = await operate({ rowId: "b", type: "remove" });
    await operate({ token: String(first.body.restoreToken), type: "restore" });
    const second = await operate({ rowId: "b", type: "remove" });

    const restored = await operate({ token: String(second.body.restoreToken), type: "restore" });

    expect(restored.body).toMatchObject({ newRowId: "b", ok: true });
    expect(labelsOf(await lines())).toEqual(["A", "B"]);
  });

  it("answers a restore sent twice under one operation id once, with the answer it gave", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const sent = {
      ...field(),
      base: await rowsKnown(),
      operation: { token: String(removed.body.restoreToken), type: "restore" },
      operationId: "one-undo",
    };

    const first = await post(VE_ROW_OPERATION_PATH, sent);
    const again = await post(VE_ROW_OPERATION_PATH, sent);

    expect(first.body).toMatchObject({ newRowId: "b", ok: true });
    expect(again.body).toEqual(first.body);
    expect(labelsOf(await lines())).toEqual(["A", "B"]);
  });

  it("keeps a token usable when the restore it asked for was refused", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const token = String(removed.body.restoreToken);
    const refused = await post(VE_ROW_OPERATION_PATH, {
      ...field(),
      base: ["a", "b"],
      operation: { token, type: "restore" },
    });
    expect(refused.status).toBe(412);

    const restored = await operate({ token, type: "restore" });

    expect(restored.body).toMatchObject({ newRowId: "b", ok: true });
  });

  it("keeps a token usable when the save of the restore failed", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const token = String(removed.body.restoreToken);
    const saving = vi.spyOn(payload, "update").mockRejectedValueOnce(new Error("Nothing is saved"));

    const failed = await operate({ token, type: "restore" });
    const isSaveAsked = saving.mock.calls.length > 0;
    saving.mockRestore();
    const restored = await operate({ token, type: "restore" });

    expect(isSaveAsked).toBe(true);
    expect(failed.body).toMatchObject({ ok: false });
    expect(restored.body).toMatchObject({ newRowId: "b", ok: true });
    expect(labelsOf(await lines())).toEqual(["A", "B"]);
  });

  it("keeps a token used when the save failed after the row was written", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const token = String(removed.body.restoreToken);
    const update = payload.update.bind(payload) as (options: unknown) => Promise<unknown>;
    const saving = vi.spyOn(payload, "update").mockImplementationOnce((async (options: unknown) => {
      await update(options);
      throw new Error("A hook failed after the save");
    }) as never);

    const failed = await operate({ token, type: "restore" });
    saving.mockRestore();
    await operate({ rowId: "b", type: "remove" });
    const again = await operate({ token, type: "restore" });

    expect(failed.body).toMatchObject({ ok: false });
    expect(again.status).toBe(412);
    expect(labelsOf(await lines())).toEqual(["A"]);
  });

  it("puts no row back when the use of the token cannot be kept", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const keeping = vi
      .spyOn(payload.kv, "set")
      .mockRejectedValueOnce(new Error("The store keeps nothing"));

    const answered = await operate({ token: String(removed.body.restoreToken), type: "restore" });
    keeping.mockRestore();

    expect(answered.body).toMatchObject({ ok: false });
    expect(labelsOf(await lines())).toEqual(["A"]);
  });
});
