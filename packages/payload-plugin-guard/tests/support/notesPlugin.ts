import type { CollectionBeforeChangeHook } from "payload";

import { createGuardedPlugin, type Guard, GuardError, project } from "../../src";

export const MACHINE_SECRET = "machine-secret-for-tests";
export const REFUSED_TITLE = "Refused by a hook";

const textOf = (raw: unknown) => {
  const text = (raw as { text?: unknown } | undefined)?.text;
  if (typeof text !== "string" || text.length > 200) {
    throw new Error("text must be a string of at most 200 characters");
  }
  return { text };
};

const idOf = (raw: unknown) => {
  const id = (raw as { id?: unknown } | undefined)?.id;
  if (typeof id !== "string" && typeof id !== "number") {
    throw new TypeError("id is required");
  }
  return { id };
};

export const notesGuard: { system?: Guard<"publish" | "read">["system"] } = {};

export interface NotesOptions {
  secret?: string;
}

export const notesPlugin = createGuardedPlugin<NotesOptions, "publish" | "read">({
  name: "notes",
  capabilities: ["publish", "read"],
  owns: () => ({ collections: ["notes-log"] }),
  manages: () => ["pages"],
  reads: (_options, config) => [config.admin.user],
  setup: ({ config, options, guard }) => {
    notesGuard.system = guard.system;
    guard.endpoint({
      kind: "panel",
      capability: "publish",
      method: "post",
      path: "/echo",
      maxBodyBytes: 1024,
      input: textOf,
      handler: ({ input, principal }) => ({ echo: input.text, user: principal.user.id }),
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      channels: ["session", "api-key"],
      method: "get",
      path: "/whoami",
      handler: ({ principal }) => ({ kind: principal.kind, channel: principal.channel }),
    });
    for (const capability of ["publish", "read"] as const) {
      guard.endpoint({
        kind: "panel",
        capability,
        channels: ["session", "mcp"],
        method: "get",
        path: `/mcp-${capability}`,
        handler: ({ principal }) => ({ channel: principal.channel }),
      });
    }
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/page/:id",
      handler: async ({ caller, params }) => {
        const page = await caller.findByID({ collection: "pages", id: params.id as string });
        return { title: page.title };
      },
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/leak",
      handler: async ({ system }): Promise<unknown> =>
        await system("read every page for a test").find({ collection: "pages" }),
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/leak-doc",
      handler: async ({ system }): Promise<unknown> => {
        const pages = await system("read the first page for a test").find({ collection: "pages" });
        return pages.docs[0];
      },
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/projected",
      handler: async ({ system }) => {
        const pages = await system("count pages for a test").find({ collection: "pages" });
        return project(pages, (result) => ({ total: result.totalDocs }));
      },
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/outside",
      handler: async ({ system }) => {
        await system("read customers for a test").find({ collection: "customers" as "pages" });
        return { reached: true };
      },
    });
    guard.endpoint({
      kind: "panel",
      capability: "publish",
      method: "post",
      path: "/fail",
      input: (raw) => raw as { guardError?: boolean },
      handler: ({ input }) => {
        if (input.guardError) {
          throw new GuardError(409, "This note is already published");
        }
        throw new Error("database password is hunter2");
      },
    });
    guard.endpoint({
      kind: "panel",
      capability: "publish",
      method: "post",
      path: "/slug",
      input: (raw) => ({ collection: (raw as { collection?: unknown }).collection }),
      handler: ({ input }) => ({ slug: guard.slug(input.collection) }),
    });
    guard.endpoint({
      kind: "panel",
      capability: "publish",
      method: "post",
      path: "/note",
      input: textOf,
      handler: async ({ input, system }) => {
        const note = await system("write a note for the caller").create({
          collection: "notes-log",
          data: { text: input.text, author: 999_999 },
        });
        return project(note, (doc) => ({ id: doc.id, author: doc.author }));
      },
    });
    guard.endpoint({
      kind: "panel",
      capability: "publish",
      method: "post",
      path: "/stamp-page",
      input: idOf,
      handler: async ({ input, system }) => {
        const page = await system("stamp a page for a test").update({
          collection: "pages",
          id: input.id,
          data: { notesStamp: "stamped by the plugin" },
        });
        return project(page, (doc) => ({ notesStamp: doc.notesStamp }));
      },
    });
    guard.endpoint({
      kind: "machine",
      secret: options.secret,
      method: "post",
      path: "/tick",
      input: textOf,
      handler: async ({ input, system }) => {
        const note = await system("record a machine tick").create({
          collection: "notes-log",
          data: { text: input.text },
        });
        return project(note, (doc) => ({ id: doc.id }));
      },
    });
    guard.endpoint({
      kind: "machine",
      secret: "",
      method: "get",
      path: "/disabled",
      handler: () => ({ reached: true }),
    });
    guard.endpoint({
      kind: "public",
      method: "get",
      path: "/ping",
      handler: (args) => ({ args: Object.keys(args).sort() }),
    });

    return {
      ...config,
      collections: [
        ...(config.collections ?? []).map((collection) =>
          collection.slug === "pages"
            ? {
                ...collection,
                fields: [
                  ...collection.fields,
                  guard.serverField({ name: "notesStamp", type: "text" as const }),
                ],
                hooks: {
                  ...collection.hooks,
                  beforeChange: [
                    ...(collection.hooks?.beforeChange ?? []),
                    guard.hook<CollectionBeforeChangeHook>(({ data }) => {
                      if (data.title === REFUSED_TITLE) {
                        throw new GuardError(403, "This title is refused by the notes plugin");
                      }
                      return data;
                    }),
                  ],
                },
              }
            : collection
        ),
        guard.collection({
          slug: "notes-log",
          locked: ["create", "update", "delete"],
          fields: [
            { name: "text", type: "text", required: true },
            guard.serverField({ name: "author", type: "number" }),
          ],
          hooks: { beforeChange: [guard.stamp("author", ({ req }) => req.user?.id)] },
        }),
      ],
    };
  },
});
