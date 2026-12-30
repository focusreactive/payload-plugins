import type { Config, Field } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createGuardedPlugin, withAccessPolicy } from "../../src";
import {
  type Booted,
  bootFixture,
  buildFixtureConfig,
  createUser,
  isAdmin,
  json,
  login,
  policy,
  temporaryDirectory,
} from "../support/fixture";

const isArchived = (doc: Record<string, unknown>) => doc.title === "Archived";
const isFrozen = (doc: Record<string, unknown>) => doc.title === "Frozen";

type HandWritten = "before the lock" | "after the lock";

const wrapped = (field: Field): Field => {
  const { update } = (field as { access: { update: (args: never) => unknown } }).access;
  return { ...field, access: { update: (args: never) => update(args) } } as Field;
};

const lockPlugin = (handWritten?: HandWritten) =>
  createGuardedPlugin<object, never>({
    name: "locks",
    capabilities: [],
    setup: ({ config, guard }) => ({
      ...config,
      collections: config.collections?.map((collection) =>
        collection.slug === "pages"
          ? {
              ...collection,
              fields: collection.fields.map((field: Field) => {
                const name = "name" in field ? field.name : undefined;
                if (name === "owner") {
                  const own =
                    handWritten === "before the lock"
                      ? { ...field, access: { update: () => true } }
                      : field;
                  const locked = guard.lockField(
                    guard.lockField(own as Field, isArchived),
                    isFrozen
                  );
                  return handWritten === "after the lock" ? wrapped(locked) : locked;
                }
                return name === "secretNote" ? guard.lockField(field, isArchived) : field;
              }),
            }
          : collection
      ),
    }),
  })({ access: {} });

const withLocks =
  (handWritten?: HandWritten) =>
  (config: Config): Config => ({
    ...config,
    plugins: [...(config.plugins ?? []), lockPlugin(handWritten)],
  });

const lockPolicy = {
  ...policy,
  collections: {
    ...policy.collections,
    pages: { ...policy.collections.pages, fields: { secretNote: { update: isAdmin } } },
  },
  plugins: { ...policy.plugins, locks: {} },
};

let booted: Booted;
let admin: Record<string, string>;
let editor: Record<string, string>;
let editorId: number;

const page = async (title: string) =>
  (
    await booted.payload.create({
      collection: "pages",
      data: { title, owner: editorId, secretNote: "old", _status: "published" },
    })
  ).id;

const patched = async (id: number | string, body: object, who: Record<string, string>) => {
  const response = await booted.request(`/pages/${id}`, {
    ...json(body, who),
    method: "PATCH",
  });
  expect(response.status).toBe(200);
  return booted.payload.findByID({ collection: "pages", id });
};

beforeAll(async () => {
  booted = await bootFixture({ policy: lockPolicy as never, extend: withLocks() });
  await createUser(booted.payload, "admin@test.local", ["admin"]);
  editorId = (await createUser(booted.payload, "editor@test.local", ["editor"])).id as number;
  admin = await login(booted, "users", "admin@test.local");
  editor = await login(booted, "users", "editor@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("guard.lockField", () => {
  it("keeps the stored value on the documents any lock matches, and lets others change it", async () => {
    expect((await patched(await page("Open"), { owner: 99 }, admin)).owner).toBe(99);
    expect((await patched(await page("Archived"), { owner: 99 }, admin)).owner).toBe(editorId);
    expect((await patched(await page("Frozen"), { owner: 99 }, admin)).owner).toBe(editorId);
  });

  it("needs both the policy and the lock to allow the write", async () => {
    const note = { secretNote: "new" };
    expect((await patched(await page("Open"), note, admin)).secretNote).toBe("new");
    expect((await patched(await page("Open"), note, editor)).secretNote).toBe("old");
    expect((await patched(await page("Archived"), note, admin)).secretNote).toBe("old");
  });

  it.each<HandWritten>(["before the lock", "after the lock"])(
    "does not hide access written by hand %s from the boot audit",
    async (handWritten) => {
      await expect(
        withAccessPolicy(
          lockPolicy as never,
          buildFixtureConfig(temporaryDirectory(), { extend: withLocks(handWritten) })
        )
      ).rejects.toThrow(/collections\.pages\.fields\.owner\.update: hand-written field access/u);
    }
  );

  it.each<HandWritten>(["before the lock", "after the lock"])(
    "keeps the lock when the policy replaces access written by hand %s",
    async (handWritten) => {
      const { fields } = lockPolicy.collections.pages;
      const config = await withAccessPolicy(
        {
          ...lockPolicy,
          collections: {
            ...lockPolicy.collections,
            pages: {
              ...lockPolicy.collections.pages,
              fields: { ...fields, owner: fields.secretNote },
            },
          },
        } as never,
        buildFixtureConfig(temporaryDirectory(), { extend: withLocks(handWritten) })
      );
      const owner = config.collections
        .find(({ slug }) => slug === "pages")
        ?.fields.find((field) => "name" in field && field.name === "owner") as {
        access: { update: (args: object) => Promise<boolean> };
      };
      const allows = (title: string, ...roles: string[]) =>
        owner.access.update({ doc: { title }, req: { user: { collection: "users", roles } } });
      expect(await allows("Open", "admin")).toBe(true);
      expect(await allows("Open", "editor")).toBe(false);
      expect(await allows("Archived", "admin")).toBe(false);
      expect(await allows("Frozen", "admin")).toBe(false);
    }
  );

  it.each([
    ["replaces its access", (field: Field) => ({ ...field, access: {} }), {}],
    [
      "copies it key by key",
      (field: Field) => Object.fromEntries(Object.entries(field)),
      { owner: { update: isAdmin } },
    ],
  ])("keeps the lock when a later plugin %s", async (_case, rebuild, fields) => {
    const rebuildOwner = (config: Config): Config => ({
      ...config,
      collections: config.collections?.map((collection) => ({
        ...collection,
        fields: collection.fields.map((field) =>
          "name" in field && field.name === "owner" ? (rebuild(field) as Field) : field
        ),
      })),
    });
    const { pages } = lockPolicy.collections;
    const config = await withAccessPolicy(
      {
        ...lockPolicy,
        collections: { ...lockPolicy.collections, pages: { ...pages, fields } },
      } as never,
      buildFixtureConfig(temporaryDirectory(), {
        extend: (fixture) => {
          const locked = withLocks()(fixture);
          return { ...locked, plugins: [...(locked.plugins ?? []), rebuildOwner] };
        },
      })
    );
    const owner = config.collections
      .find(({ slug }) => slug === "pages")
      ?.fields.find((field) => "name" in field && field.name === "owner") as {
      access: { update: (args: object) => unknown };
    };
    const user = { collection: "users", roles: ["admin"] };
    const allows = async (title: string) => owner.access.update({ doc: { title }, req: { user } });
    expect([await allows("Open"), await allows("Archived")]).toEqual([true, false]);
  });

  it("is refused by the boot audit anywhere but on the update of a field", async () => {
    const movedLock = createGuardedPlugin<object, never>({
      name: "locks",
      capabilities: [],
      setup: ({ config, guard }) => ({
        ...config,
        collections: config.collections?.map((collection) => {
          if (collection.slug !== "pages") return collection;
          const { access } = guard.lockField(
            { name: "any", type: "text" } as Field,
            isArchived
          ) as {
            access: { update: () => boolean };
          };
          return {
            ...collection,
            fields: collection.fields.map((field: Field) =>
              "name" in field && field.name === "owner"
                ? ({ ...field, access: { read: access.update, create: access.update } } as Field)
                : field
            ),
          };
        }),
      }),
    })({ access: {} });
    await expect(
      withAccessPolicy(
        lockPolicy as never,
        buildFixtureConfig(temporaryDirectory(), {
          extend: (config) => ({ ...config, plugins: [...(config.plugins ?? []), movedLock] }),
        })
      )
    ).rejects.toThrow(
      /fields\.owner\.create: hand-written[\s\S]*fields\.owner\.read: hand-written/u
    );
  });
});
