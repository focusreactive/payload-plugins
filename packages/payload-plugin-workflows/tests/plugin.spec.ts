import { anyone } from "@focus-reactive/payload-plugin-guard";
import type { CollectionConfig, Config, Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import { warnWithoutRunner, workflowsPlugin, type WorkflowsSettings } from "../src/plugin";
import { readableWorkflowRuns } from "../src/server/access";
import { listWorkflowDefinitions } from "../src/server/queries";
import { editorialReview, minimal } from "./fixtures";

const config = (): Config =>
  ({
    collections: [
      {
        slug: "pages",
        fields: [{ name: "title", type: "text" }],
        versions: { drafts: true },
        hooks: { afterChange: [() => null] },
      },
      { slug: "posts", fields: [] },
    ],
    admin: { components: { afterNavLinks: ["x"] } },
    jobs: { tasks: [{ slug: "mine", handler: () => ({ output: {} }) }] },
    custom: { keep: 1 },
  }) as unknown as Config;

const notify = async () => undefined;

const ACCESS = { view: anyone, start: anyone, fire: anyone, abort: anyone };

const run = async (options: Partial<Parameters<typeof workflowsPlugin>[0]> = {}) =>
  (await workflowsPlugin({
    access: ACCESS,
    workflows: [editorialReview],
    effects: { "notify-author": notify },
    ...options,
  })(config())) as Config;

const bySlug = (result: Config, slug: string) =>
  result.collections?.find((collection) => collection.slug === slug) as CollectionConfig;

describe("workflowsPlugin", () => {
  it("adds the instances collection, owned by the plugin with every write locked", async () => {
    const result = await run();
    const instances = bySlug(result, "workflow-instances");
    // Access comes from the access policy, never from the plugin.
    expect(instances.access).toBeUndefined();
    const { plugins } = result.custom!["@focus-reactive/payload-plugin-guard"] as {
      plugins: { name: string; locked: { collections: Record<string, string[]> } }[];
    };
    const [guarded] = plugins;
    expect(guarded?.name).toBe("workflows");
    expect(guarded?.locked.collections).toEqual({
      "workflow-instances": ["create", "update", "delete"],
      "workflow-events": ["create", "update", "delete"],
    });
    const read = readableWorkflowRuns as unknown as (a: unknown) => Promise<unknown>;
    // No subject collection to narrow by here (the integration tests cover per-document rules).
    const payload = { config: { admin: { user: "users" } }, collections: {} };
    expect(await read({ req: { payload, user: { id: 1, collection: "users" } } })).toBe(true);
    // A user of another auth collection (e.g. API clients) is not an admin user.
    expect(await read({ req: { payload, user: { id: 1, collection: "clients" } } })).toBe(false);
    expect(await read({ req: { payload, user: null } })).toBe(false);
    const names = instances.fields.map((field) => ("name" in field ? field.name : null));
    expect(names).toEqual([
      "workflow",
      "subjectCollection",
      "subjectId",
      "stage",
      "status",
      "fields",
      "activities",
      "fired",
      "visit",
      "visited",
      "nextSeq",
      "startedBy",
      "schemaVersion",
      "definitionVersion",
      "assignees",
      "revision",
      "activeKey",
      "completedAt",
      "publishedAt",
      "approved",
    ]);
    expect(instances.fields.find((f) => "name" in f && f.name === "activeKey")).toMatchObject({
      unique: true,
    });
    // The hooks' per-save lookup has an index of its own.
    expect(instances.indexes).toEqual([{ fields: ["subjectCollection", "subjectId", "status"] }]);
    // Payload's list view reads only the shown columns, plus what the cells and links need.
    expect(instances.admin?.enableListViewSelectAPI).toBe(true);
    expect(instances.forceSelect).toEqual({
      workflow: true,
      subjectCollection: true,
      subjectId: true,
      stage: true,
      status: true,
    });
  });

  it("adds the events collection: append-only, read like runs, hidden from the nav", async () => {
    const events = bySlug(await run(), "workflow-events");
    expect(events.access).toBeUndefined();
    expect(events.fields[0]).toMatchObject({
      name: "run",
      type: "relationship",
      relationTo: "workflow-instances",
      maxDepth: 0,
    });
    expect(events.admin?.hidden).toBe(true);
    expect(events.timestamps).toBe(false);
    const names = events.fields.map((field) => ("name" in field ? field.name : null));
    expect(names).toEqual([
      "run",
      "seq",
      "type",
      "at",
      "workflow",
      "subjectCollection",
      "subjectId",
      "stage",
      "actorId",
      "via",
      "cause",
      "activity",
      "action",
      "transition",
      "toStage",
      "effect",
      "status",
      "detail",
    ]);
    expect(events.indexes).toEqual([
      { fields: ["run", "seq"], unique: true },
      { fields: ["subjectCollection", "subjectId"] },
    ]);
    const indexed = events.fields.flatMap((field) =>
      "name" in field && "index" in field && field.index ? [field.name] : []
    );
    expect(indexed).toEqual(["type", "at", "actorId"]);
  });

  it("injects the indicator and the hooks into subject collections only, with no sidebar field", async () => {
    const result = (await workflowsPlugin({
      access: ACCESS,
      workflows: [editorialReview],
      effects: { "notify-author": notify },
    })({
      ...config(),
      collections: [
        {
          ...config().collections![0]!,
          admin: { components: { views: { edit: { default: { actions: ["x"] } } } } },
        },
        { slug: "posts", fields: [] },
      ],
    } as Config)) as Config;
    const pages = bySlug(result, "pages");
    expect(pages.fields).toEqual([{ name: "title", type: "text" }]);
    expect(pages.admin?.components?.views?.edit?.default?.actions).toEqual([
      "x",
      "@focus-reactive/payload-plugin-workflows/rsc#WorkflowHeaderAction",
    ]);
    expect(
      bySlug(await run(), "pages").admin?.components?.views?.edit?.default?.actions
    ).toHaveLength(1);
    expect(pages.hooks?.afterChange).toHaveLength(2);
    expect(pages.hooks?.beforeChange).toHaveLength(1);
    expect(pages.hooks?.beforeDelete).toHaveLength(1);
    expect(pages.hooks?.afterDelete).toHaveLength(1);
    expect(bySlug(result, "posts")).toEqual({ slug: "posts", fields: [] });
  });

  it("registers its endpoints under its name, jobs and its config, and leaves the nav alone", async () => {
    const result = await run();
    expect(result.admin?.components).toEqual({ afterNavLinks: ["x"] });
    expect((result.endpoints ?? []).map((e) => `${e.method} ${e.path}`)).toEqual([
      "get /workflows/capabilities",
      "get /workflows/state",
      "get /workflows/history",
      "post /workflows/start",
      "post /workflows/fire",
      "post /workflows/abort",
    ]);
    expect(bySlug(result, "workflow-instances").endpoints).toBeUndefined();
    const tasks = result.jobs?.tasks ?? [];
    expect(tasks.map((t) => t.slug)).toEqual([
      "mine",
      "workflowsPluginEffect",
      "workflowsPluginTick",
    ]);
    expect(tasks[1]?.retries).toBe(2);
    // Effects of one run are serialised only when the host turned Payload's concurrency on.
    expect(tasks[1]?.concurrency).toBeUndefined();
    // The tick is not scheduled: a host that needs it queues it itself.
    expect(tasks[2]?.schedule).toBeUndefined();
    const settings = result.custom?.workflows as WorkflowsSettings;
    expect(result.custom?.keep).toBe(1);
    expect(settings.workflows).toEqual([editorialReview]);
    expect(settings.roles({ roles: ["a", 1], collection: "users" } as never)).toEqual(["a"]);
    expect(settings.roles({ role: "b" } as never)).toEqual(["b"]);
    expect(settings.roles({} as never)).toEqual([]);
  });

  it("adds its English strings under `workflows` for every locale, under the host's own", async () => {
    const result = (await workflowsPlugin({
      access: ACCESS,
      workflows: [editorialReview],
      effects: { "notify-author": notify },
    })({
      ...config(),
      i18n: {
        translations: {
          en: { custom: { hello: "Hi" }, workflows: { widgetViewAll: "All" } },
          de: { workflows: { widgetTitle: "Arbeitsabläufe" } },
        },
      },
    } as unknown as Config)) as Config;
    const translations = result.i18n?.translations as Record<
      string,
      Record<string, Record<string, string>>
    >;
    expect(translations.en?.custom).toEqual({ hello: "Hi" });
    expect(translations.en?.workflows?.widgetTitle).toBe("Workflows");
    expect(translations.en?.workflows?.widgetViewAll).toBe("All");
    expect(translations.de?.workflows?.widgetTitle).toBe("Arbeitsabläufe");
    expect(translations.de?.workflows?.widgetWaiting).toBe("Waiting on you");
  });

  it("serialises a run's effects with Payload's concurrency key when the host enables it", async () => {
    const result = (await workflowsPlugin({
      access: ACCESS,
      workflows: [editorialReview],
      effects: { "notify-author": notify },
    })({
      ...config(),
      jobs: { ...config().jobs, enableConcurrencyControl: true },
    } as Config)) as Config;
    const effect = result.jobs?.tasks?.find((task) => task.slug === "workflowsPluginEffect");
    const key = effect?.concurrency as (args: { input: object; queue: string }) => string;
    expect(key({ input: { instanceId: "42" }, queue: "workflows-plugin" })).toBe(
      "workflowsPluginEffect:42"
    );
  });

  it("disabled, keeps the runs collection (data and schema) and the jobs, and nothing else", async () => {
    const original = config();
    const result = (await workflowsPlugin({
      access: ACCESS,
      enabled: false,
      workflows: [editorialReview],
    })(original)) as Config;
    // The host's collections untouched: no hooks, no indicator.
    expect(bySlug(result, "pages")).toBe(original.collections?.[0]);
    const runs = bySlug(result, "workflow-instances");
    expect(runs.fields.map((field) => ("name" in field ? field.name : null))).toEqual(
      bySlug(await run(), "workflow-instances").fields.map((field) =>
        "name" in field ? field.name : null
      )
    );
    expect(runs.endpoints).toBeUndefined();
    expect(runs.admin?.hidden).toBe(true);
    expect(JSON.stringify(runs.fields)).not.toContain("payload-plugin-workflows/");
    expect(result.jobs?.tasks?.map((task) => task.slug)).toEqual([
      "mine",
      "workflowsPluginEffect",
      "workflowsPluginTick",
    ]);
    expect((result.endpoints ?? []).map((e) => e.path)).toEqual(["/workflows/capabilities"]);
    expect(result.admin).toEqual(original.admin);
    expect(result.custom?.workflows).toBeDefined();
  });

  it("validates everything at once: definitions, unique names, collections, effect handlers", async () => {
    const broken = { ...minimal(), collections: ["nope"], initialStage: "zzz" };
    await expect(
      workflowsPlugin({
        access: ACCESS,
        workflows: [editorialReview, editorialReview, broken],
      })(config())
    ).rejects.toThrowError(
      [
        "workflowsPlugin() failed validation (5 issues):",
        '  - workflows[0].stages[1].activities[0].actions[2].effects[0]: no handler is registered for effect "notify-author"',
        '  - workflows[1].name: duplicate workflow name "editorial-review"',
        '  - workflows[1].stages[1].activities[0].actions[2].effects[0]: no handler is registered for effect "notify-author"',
        '  - workflows[2].initialStage: initial stage "zzz" is not a declared stage. Known stages: "a", "b"',
        '  - workflows[2].collections[0]: collection "nope" is not in the config',
      ].join("\n")
    );
  });
});

describe("the workflows list (runs collection in the admin)", () => {
  const instances = async () => bySlug(await run(), "workflow-instances");
  const field = async (name: string) =>
    (await instances()).fields.find((entry) => "name" in entry && entry.name === name) as {
      admin?: { hidden?: boolean; components?: { Cell?: unknown } };
    };

  it("is a visible list, read-only, whose rows open their document", async () => {
    const { admin, defaultSort } = await instances();
    expect(admin?.hidden).toBeUndefined();
    expect(defaultSort).toBe("-updatedAt");
    expect(admin?.defaultColumns).toEqual([
      "subjectId",
      "workflow",
      "stage",
      "status",
      "assignees",
      "updatedAt",
    ]);
    const url = admin?.formatDocURL?.({
      collectionSlug: "workflow-instances",
      defaultURL: "/admin/collections/workflow-instances/1",
      doc: { subjectCollection: "pages", subjectId: "12" },
      req: { payload: { config: { routes: { admin: "/admin" } } } } as never,
    });
    expect(url).toBe("/admin/collections/pages/12");
  });

  it("sits in the nav group the host names", async () => {
    const group = { en: "Editorial" };
    expect(bySlug(await run({ adminGroup: group }), "workflow-instances").admin?.group).toBe(group);
  });

  it("hides the run's internals and renders names through the plugin's cells", async () => {
    for (const name of [
      "fields",
      "activities",
      "fired",
      "visit",
      "visited",
      "nextSeq",
      "startedBy",
      "schemaVersion",
      "definitionVersion",
      "revision",
      "activeKey",
    ]) {
      expect((await field(name)).admin?.hidden, name).toBe(true);
    }
    expect((await field("subjectId")).admin?.components?.Cell).toBe(
      "@focus-reactive/payload-plugin-workflows/client#SubjectCell"
    );
    expect((await field("assignees")).admin?.components?.Cell).toBe(
      "@focus-reactive/payload-plugin-workflows/client#WaitingOnCell"
    );
    for (const name of ["workflow", "stage", "status"]) {
      expect((await field(name)).admin?.components?.Cell, name).toBe(
        "@focus-reactive/payload-plugin-workflows/rsc#RunCell"
      );
    }
  });
});

describe("dashboard widget", () => {
  it("knows each workflow's final stages, which its board leaves out", async () => {
    const payload = { config: { custom: (await run()).custom } } as unknown as Payload;
    const [def] = listWorkflowDefinitions(payload).definitions;
    expect(def?.stages.map((stage) => [stage.name, stage.final])).toEqual(
      editorialReview.stages.map((stage) => [stage.name, (stage.transitions ?? []).length === 0])
    );
    expect(def?.stages.at(-1)?.final).toBe(true);
    expect(def?.stages[0]?.final).toBe(false);
  });

  const ours = { widgetSlug: "workflows-plugin", width: "full" };
  const withAdmin = async (admin: Record<string, unknown>) =>
    (await workflowsPlugin({
      access: ACCESS,
      workflows: [editorialReview],
      effects: { "notify-author": notify },
    })({
      ...config(),
      admin: { ...config().admin, ...admin },
    } as Config)) as Config;

  it("registers the widget after the host's widgets", async () => {
    const dashboard = (
      await withAdmin({
        dashboard: { widgets: [{ slug: "mine", Component: "x" }] },
      })
    ).admin?.dashboard;
    expect(dashboard?.widgets.map((widget) => widget.slug)).toEqual(["mine", "workflows-plugin"]);
    expect(dashboard?.widgets[1]).toMatchObject({
      Component: "@focus-reactive/payload-plugin-workflows/rsc#WorkflowsWidget",
      minWidth: "medium",
    });
  });

  it("without a host layout, puts it first and keeps Payload's default collections widget", async () => {
    expect((await run()).admin?.dashboard?.defaultLayout).toEqual([
      ours,
      { widgetSlug: "collections", width: "full" },
    ]);
    // The rest of the host's admin config is untouched.
    expect((await run()).admin?.components).toEqual({ afterNavLinks: ["x"] });
  });

  it("appends it to a host's array layout, once", async () => {
    const host = [{ widgetSlug: "mine", width: "medium" }];
    expect(
      (await withAdmin({ dashboard: { widgets: [], defaultLayout: host } })).admin?.dashboard
    ).toMatchObject({ defaultLayout: [...host, ours] });
    const placed = [ours, ...host];
    expect(
      (await withAdmin({ dashboard: { widgets: [], defaultLayout: placed } })).admin?.dashboard
        ?.defaultLayout
    ).toEqual(placed);
  });

  it("wraps a host's layout function", async () => {
    const host = vi.fn(async () => [{ widgetSlug: "mine", width: "small" as const }]);
    const layout = (await withAdmin({ dashboard: { widgets: [], defaultLayout: host } })).admin
      ?.dashboard?.defaultLayout;
    expect(typeof layout).toBe("function");
    const req = { user: { id: 1 } };
    const result = await (layout as (args: { req: unknown }) => Promise<unknown>)({ req });
    expect(host).toHaveBeenCalledWith({ req });
    expect(result).toEqual([{ widgetSlug: "mine", width: "small" }, ours]);
  });

  it("is left out with `dashboard: false`", async () => {
    const result = (await workflowsPlugin({
      access: ACCESS,
      workflows: [editorialReview],
      effects: { "notify-author": notify },
      dashboard: false,
    })(config())) as Config;
    expect(result.admin).toEqual(config().admin);
  });
});

describe("publish guards need drafts", () => {
  it("rejects a publish guard on a workflow whose collections include one without drafts", async () => {
    const def = { ...editorialReview, collections: ["pages", "posts"] };
    const withDrafts = () =>
      ({
        ...config(),
        collections: [
          { slug: "pages", fields: [], versions: { drafts: true } },
          { slug: "posts", fields: [] },
        ],
      }) as unknown as Config;
    await expect(
      workflowsPlugin({
        access: ACCESS,
        workflows: [def],
        effects: { "notify-author": notify },
      })(withDrafts())
    ).rejects.toThrowError(
      [
        "workflowsPlugin() failed validation (1 issue):",
        '  - workflows[0].stages[1].guards[0]: workflow "editorial-review" stage "review" guard "hold-publish" holds "publish", but collection "posts" has no drafts (versions.drafts), so it has no publish to hold. Enable drafts on "posts" or guard "update" instead',
      ].join("\n")
    );
    await expect(
      workflowsPlugin({
        access: ACCESS,
        workflows: [{ ...editorialReview, collections: ["pages"] }],
        effects: { "notify-author": notify },
      })(withDrafts())
    ).resolves.toBeDefined();
  });
});

/** A `visibility` option with these fields. */
const visibility = (fields: unknown[]) => ({
  fields: fields as never,
  fromDocument: () => ({}),
  read: () => true,
});

describe("requiredToPublish and visibility at config time", () => {
  const withDrafts = () =>
    ({
      ...config(),
      collections: [
        { slug: "pages", fields: [], versions: { drafts: true } },
        { slug: "posts", fields: [] },
      ],
    }) as unknown as Config;
  const minimalOn = (collections: string[], requiredToPublish?: string) => ({
    ...minimal(),
    collections,
    ...(requiredToPublish === undefined ? {} : { requiredToPublish }),
  });

  it("rejects requiredToPublish on a collection without drafts", async () => {
    await expect(
      workflowsPlugin({
        access: ACCESS,
        workflows: [minimalOn(["pages", "posts"], "b")],
      })(withDrafts())
    ).rejects.toThrowError(
      [
        "workflowsPlugin() failed validation (1 issue):",
        '  - workflows[0].requiredToPublish: workflow "minimal" is required to publish, but collection "posts" has no drafts (versions.drafts), so it has no publish to require it for. Enable drafts on "posts" or leave `requiredToPublish` out',
      ].join("\n")
    );
    await expect(
      workflowsPlugin({
        access: ACCESS,
        workflows: [minimalOn(["pages"], "b")],
      })(withDrafts())
    ).resolves.toBeDefined();
  });

  it("rejects visibility fields without a name or named like the runs' own columns", async () => {
    const issues = workflowsPlugin({
      access: ACCESS,
      workflows: [minimalOn(["pages"])],
      visibility: visibility([
        { name: "tenant", type: "text" },
        { name: "status", type: "text" },
        { name: "createdAt", type: "date" },
        { type: "row", fields: [] },
        { name: "tenant", type: "text" },
      ]),
    })(withDrafts());
    await expect(issues).rejects.toThrowError(
      [
        "workflowsPlugin() failed validation (4 issues):",
        '  - visibility.fields[1].name: "status" is a column of the plugin\'s runs collection; choose another name',
        '  - visibility.fields[2].name: "createdAt" is a column of the plugin\'s runs collection; choose another name',
        "  - visibility.fields[3]: needs a name (layout fields such as rows and tabs are not supported)",
        '  - visibility.fields[4].name: duplicate field name "tenant"',
      ].join("\n")
    );
  });

  it("adds the visibility fields to the runs collection, read-only, enabled or not", async () => {
    for (const enabled of [true, false]) {
      const result = (await workflowsPlugin({
        access: ACCESS,
        enabled,
        workflows: [minimalOn(["pages"])],
        visibility: visibility([{ name: "tenant", type: "text", index: true }]),
      })(withDrafts())) as Config;
      expect(bySlug(result, "workflow-instances").fields.at(-1)).toEqual({
        name: "tenant",
        type: "text",
        index: true,
        admin: { readOnly: true },
      });
    }
    // Nothing is added to the events: they follow their run.
    const result = (await workflowsPlugin({
      access: ACCESS,
      workflows: [minimalOn(["pages"])],
      visibility: visibility([{ name: "tenant", type: "text" }]),
    })(withDrafts())) as Config;
    expect(
      bySlug(result, "workflow-events").fields.some(
        (field) => "name" in field && field.name === "tenant"
      )
    ).toBe(false);
  });
});

describe("jobs runner warning at init", () => {
  const payloadWith = (autoRun: unknown) => {
    const warn = vi.fn();
    return {
      warn,
      payload: { config: { jobs: { autoRun } }, logger: { warn } } as unknown as Payload,
    };
  };
  const options = { workflows: [editorialReview], effects: { "notify-author": notify } };

  it("warns once, naming the effects and how to configure the runner, when nothing runs the queue", async () => {
    for (const autoRun of [undefined, [{ queue: "default" }], () => [{ queue: "other" }]]) {
      const { payload, warn } = payloadWith(autoRun);
      await warnWithoutRunner(payload, options.workflows);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain('"notify-author"');
      expect(warn.mock.calls[0]?.[0]).toContain('autoRun: [{ queue: "workflows-plugin"');
    }
  });

  it("stays quiet when autoRun covers the queue, or there is nothing to run", async () => {
    for (const autoRun of [
      [{ queue: "workflows-plugin" }],
      [{ allQueues: true }],
      async () => [{ queue: "workflows-plugin" }],
    ]) {
      const { payload, warn } = payloadWith(autoRun);
      await warnWithoutRunner(payload, options.workflows);
      expect(warn).not.toHaveBeenCalled();
    }
    const { payload, warn } = payloadWith(undefined);
    await warnWithoutRunner(payload, [minimal()]);
    expect(warn).not.toHaveBeenCalled();
  });
});
