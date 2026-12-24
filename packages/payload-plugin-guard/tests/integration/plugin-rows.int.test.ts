import { createLocalReq, type TypedUser } from "payload";
import { afterAll, beforeAll, expect, it } from "vitest";

import { createGuardedPlugin, type Guard } from "../../src";
import { bootFixture, type Booted, createUser, policy } from "../support/fixture";

const peekGuard: { system?: Guard<never>["system"] } = {};

const peekPlugin = createGuardedPlugin<object, never>({
  name: "peek",
  capabilities: [],
  manages: () => ["notes-log"],
  setup: ({ config, guard }) => {
    peekGuard.system = guard.system;
    return config;
  },
});

let booted: Booted;

beforeAll(async () => {
  booted = await bootFixture({
    policy: { ...policy, plugins: { ...policy.plugins, peek: {} } },
    extend: (config) => ({
      ...config,
      plugins: [...(config.plugins ?? []), peekPlugin({ access: {} })],
    }),
  });
});

afterAll(async () => {
  await booted?.cleanup();
});

it("refuses row writes on a collection another plugin owns and locks, even when this one manages it", async () => {
  const { payload } = booted;
  const admin = await createUser(payload, "admin@test.local", ["admin"]);
  const req = await createLocalReq(
    { user: { ...admin, collection: "users" } as unknown as TypedUser },
    payload
  );
  const peek = peekGuard.system?.(req, "probe another plugin's rows for a test");
  await expect(peek?.insertRow({ collection: "notes-log", data: { text: "x" } })).rejects.toThrow(
    /the plugin "peek" owns and locks "create"; "notes-log" is not one/u
  );
  await expect(
    peek?.deleteRows({ collection: "notes-log", where: { id: { exists: true } } })
  ).rejects.toThrow(/the plugin "peek" owns and locks "delete"/u);
});
