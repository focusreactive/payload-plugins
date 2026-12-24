import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { bootFixture, type Booted, createUser, json, login, PASSWORD } from "../support/fixture";
import { REFUSED_TITLE } from "../support/notesPlugin";

const API_KEY = "listener-api-key-for-tests";

let booted: Booted;
let viewer: Record<string, string>;
let editor: Record<string, string>;
let customer: Record<string, string>;
let listener: (event: object) => unknown = () => undefined;

const heard = async (send: () => Promise<Response>) => {
  const events: object[] = [];
  listener = (event) => {
    events.push(event);
  };
  const response = await send();
  return { status: response.status, body: await response.text(), events };
};

beforeAll(async () => {
  booted = await bootFixture({ policyOptions: { onRefusal: (event) => listener(event) as void } });
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"], { enableAPIKey: true, apiKey: API_KEY });
  await createUser(payload, "editor@test.local", ["editor"]);
  await createUser(payload, "viewer@test.local", ["viewer"]);
  await payload.create({
    collection: "customers",
    data: { email: "customer@test.local", password: PASSWORD },
    overrideAccess: true,
  });
  viewer = await login(booted, "users", "viewer@test.local");
  editor = await login(booted, "users", "editor@test.local");
  customer = await login(booted, "customers", "customer@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("onRefusal", () => {
  it("hears each refusal with its status, plugin, path, principal and reason", async () => {
    const event = (fields: object) =>
      expect.objectContaining({
        plugin: "notes",
        method: "POST",
        path: "/api/notes/echo",
        ...fields,
      });
    const send = (headers: Record<string, string>) =>
      booted.request("/notes/echo", json({ text: "hi" }, headers));

    expect((await heard(() => send({}))).events).toEqual([
      event({ status: 401, principal: "anonymous", channel: "none", reason: "anonymous" }),
    ]);
    expect((await heard(() => send(customer))).events).toEqual([
      event({ status: 403, principal: "foreign", channel: "session", reason: "foreign" }),
    ]);
    expect((await heard(() => send({ authorization: `users API-Key ${API_KEY}` }))).events).toEqual(
      [event({ status: 403, principal: "panel", channel: "api-key", reason: "channel" })]
    );
    expect((await heard(() => send(viewer))).events).toEqual([
      event({ status: 403, principal: "panel", reason: "capability", capability: "publish" }),
    ]);
    expect(
      (
        await heard(() =>
          booted.request("/notes/tick", json({ text: "hi" }, { authorization: "Bearer wrong" }))
        )
      ).events
    ).toEqual([
      expect.objectContaining({ status: 401, path: "/api/notes/tick", reason: "secret" }),
    ]);
    expect(
      (await heard(() => booted.request("/pages", json({ title: REFUSED_TITLE }, editor)))).events
    ).toEqual([
      expect.objectContaining({
        status: 403,
        path: "/api/pages",
        principal: "panel",
        reason: "access",
      }),
    ]);
  });

  it("hands the listener a frozen event without the request", async () => {
    const { events } = await heard(() =>
      booted.request("/notes/echo", json({ text: "hi" }, viewer))
    );
    expect(events).toHaveLength(1);
    expect(Object.isFrozen(events[0])).toBe(true);
    expect(Object.keys(events[0] as object)).not.toContain("req");
  });

  it("keeps the refusal when the listener throws or rejects, and logs the failure", async () => {
    const errors = vi.spyOn(booted.payload.logger, "error");
    const refused = await heard(() => booted.request("/notes/echo", json({ text: "hi" }, viewer)));
    for (const failing of [
      () => {
        throw new Error("listener broke");
      },
      () => Promise.reject(new Error("listener rejected")),
    ]) {
      listener = failing;
      const response = await booted.request("/notes/echo", json({ text: "hi" }, viewer));
      expect(response.status).toBe(refused.status);
      expect(await response.text()).toBe(refused.body);
    }
    await vi.waitFor(() =>
      expect(errors.mock.calls.map(([, message]) => message)).toEqual([
        "[guard] the onRefusal listener failed",
        "[guard] the onRefusal listener failed",
      ])
    );
    errors.mockRestore();
  });

  it("stops the boot when onRefusal is not a function", async () => {
    await expect(bootFixture({ policyOptions: { onRefusal: "log" as never } })).rejects.toThrow(
      "onRefusal must be a function"
    );
  });
});
