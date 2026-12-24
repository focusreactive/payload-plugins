import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Booted, boot, createUser, login, send } from "../support/fixture";

const PRESET = {
  name: "Big hero",
  presetBlock: [{ blockType: "hero", heading: "Welcome" }],
};

let booted: Booted;
let presetId: number | string;
const callers: Record<string, Record<string, string>> = {};

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "users", "editor@example.com", ["editor"]);
  await createUser(payload, "users", "viewer@example.com", ["viewer"]);
  await createUser(payload, "customers", "customer@example.com");
  callers.anonymous = {};
  callers.customer = await login(booted, "customers", "customer@example.com");
  callers.viewer = await login(booted, "users", "viewer@example.com");
  callers.editor = await login(booted, "users", "editor@example.com");
  presetId = (await payload.create({ collection: "presets", data: PRESET })).id;
});

afterAll(async () => {
  await booted?.cleanup();
});

const create = (who: string) => booted.request("/presets", send(PRESET, callers[who], "POST"));
const update = (who: string) =>
  booted.request(`/presets/${presetId}`, send({ name: "Renamed" }, callers[who]));
const remove = (who: string) =>
  booted.request(`/presets/${presetId}`, { method: "DELETE", headers: callers[who] });
const list = (who: string) => booted.request("/presets", { headers: callers[who] });

describe("the presets collection", () => {
  it.each(["anonymous", "customer", "viewer"])(
    "refuses to create, update or delete a preset for %s",
    async (who) => {
      expect((await create(who)).status).toBe(403);
      expect((await update(who)).status).toBe(403);
      expect((await remove(who)).status).toBe(403);
      expect((await booted.payload.findByID({ collection: "presets", id: presetId })).name).toBe(
        PRESET.name
      );
    }
  );

  it.each(["anonymous", "customer"])("refuses to list presets for %s", async (who) => {
    expect((await list(who)).status).toBe(403);
  });

  it("lets a user the policy admits save, list, rename and delete a preset", async () => {
    const created = await create("editor");
    expect(created.status).toBe(201);
    const { doc } = (await created.json()) as { doc: { id: number; presetBlock: unknown[] } };
    expect(doc.presetBlock).toMatchObject([{ blockType: "hero", heading: "Welcome" }]);

    const listed = (await (await list("viewer")).json()) as { totalDocs: number };
    expect(listed.totalDocs).toBe(2);

    expect(
      (await booted.request(`/presets/${doc.id}`, send({ name: "Renamed" }, callers.editor))).status
    ).toBe(200);
    expect(
      (await booted.request(`/presets/${doc.id}`, { method: "DELETE", headers: callers.editor }))
        .status
    ).toBe(200);
  });
});
