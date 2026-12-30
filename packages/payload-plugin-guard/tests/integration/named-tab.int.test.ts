import { expect, it } from "vitest";

import { bootFixture, createUser, isAdmin, json, login, policy } from "../support/fixture";

it("applies the policy rules of a named tab to the whole tab", async () => {
  const booted = await bootFixture({
    policy: {
      ...policy,
      collections: {
        ...policy.collections,
        pages: {
          ...policy.collections.pages,
          fields: { seo: { read: isAdmin, update: isAdmin } },
        },
      },
    } as never,
    extend: (fixture) => ({
      ...fixture,
      collections: fixture.collections?.map((collection) =>
        collection.slug === "pages"
          ? {
              ...collection,
              fields: [
                ...collection.fields,
                {
                  type: "tabs",
                  tabs: [{ name: "seo", fields: [{ name: "note", type: "text" }] }],
                },
              ],
            }
          : collection
      ),
    }),
  });
  const { payload } = booted;
  const editor = await createUser(payload, "tab-editor@test.local", ["editor"]);
  const { id } = await payload.create({
    collection: "pages",
    data: {
      title: "Tab",
      owner: editor.id,
      seo: { note: "for admins" },
      _status: "published",
    } as never,
  });
  const headers = await login(booted, "users", "tab-editor@test.local");
  const answer = await booted.request(`/pages/${id}`, {
    ...json({ title: "Tab 2", seo: { note: "changed" } }, headers),
    method: "PATCH",
  });
  expect(answer.status).toBe(200);
  expect(await answer.text()).not.toContain("for admins");
  expect(await payload.findByID({ collection: "pages", id })).toMatchObject({
    title: "Tab 2",
    seo: { note: "for admins" },
  });
  await booted.cleanup();
});
