import {
  createLocalReq,
  getAccessResults,
  handleEndpoints,
  type Payload,
  type TypedUser,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { settingsEntries } from "../../../../../packages/payload-plugin-admin-kit/src/settings/entries";
import { visibleSidebar } from "../../../../../packages/payload-plugin-admin-kit/src/sidebar/resolve";
import { createItems } from "../../../../../packages/payload-plugin-admin-kit/src/create/items";
import { viewerRoles } from "../../../../../packages/payload-plugin-admin-kit/src/roles";
import { adminKitOptions } from "../../adminKit";
import type { ROLES } from "../../collections/Users";
import { schedulePublish } from "../../seed/scheduledPublish";
import { bootDevAppPayload } from "../audit-log/bootAuditPayload";

const PASSWORD = "dev-app-password-1";

type Viewer = { user: TypedUser; headers: Record<string, string> };

let ctx: { payload: Payload; cleanup: () => Promise<void> };

const request = async (path: string, init?: RequestInit) => {
  const response = await handleEndpoints({
    config: ctx.payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

const viewerWith = async (name: string, roles: (typeof ROLES)[number][]): Promise<Viewer> => {
  const email = `admin-kit-${name}@dev.local`;
  const user = await ctx.payload.create({
    collection: "users",
    data: { email, password: PASSWORD, roles, title: `Kit ${name}` },
  });
  const { token } = await ctx.payload.login({
    collection: "users",
    data: { email, password: PASSWORD },
  });
  return {
    user: { ...user, collection: "users" },
    headers: { authorization: `JWT ${token}` },
  };
};

const widgetsOf = async ({ headers }: Viewer) => {
  const { body } = await request("/admin-kit/dashboard-settings", { headers });
  const { widgets, roleDefaults } = body as { widgets: { key: string }[]; roleDefaults: string[] };
  return { catalog: widgets.map(({ key }) => key), roleDefaults };
};

const panelOf = async ({ user, headers }: Viewer) => {
  const { payload } = ctx;
  const req = await createLocalReq({ user }, payload);
  const permissions = await getAccessResults({ req });
  const roles = viewerRoles(adminKitOptions, user);
  const { body: held } = await request("/admin-kit/capabilities", { headers });
  const viewer = {
    options: adminKitOptions,
    permissions,
    roles,
    opensViews: held.openViews === true,
    visibleEntities: {
      collections: payload.config.collections.map(({ slug }) => slug),
      globals: payload.config.globals.map(({ slug }) => slug),
    },
  };
  const { config } = payload;
  return {
    held,
    sections: visibleSidebar(viewer).map(({ title }) => title),
    entries: visibleSidebar(viewer).flatMap(({ groups }) =>
      groups.flatMap((group) =>
        group.entries.map((entry) => ("collection" in entry ? entry.collection : "other"))
      )
    ),
    settings: settingsEntries({ config, i18n: req.i18n, viewer, renderIcon: () => null }).map(
      ({ id }) => id
    ),
    create: createItems({
      config,
      permissions,
      roles,
      i18n: req.i18n,
      entries: adminKitOptions.create?.collections ?? [],
    }).map(({ slug }) => slug),
  };
};

const ADMIN_ONLY = ["team", "busiest", "people"];

beforeAll(async () => {
  ctx = await bootDevAppPayload();
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("apps/dev admin kit with its access policy", () => {
  it.each([
    ["no role", []],
    ["the author role", ["author"]],
  ] as const)("gives a user with %s nothing reserved for admins", async (_label, roles) => {
    const viewer = await viewerWith(roles[0] ?? "no-role", [...roles]);

    const { catalog, roleDefaults } = await widgetsOf(viewer);
    expect(catalog).toContain("band");
    for (const widget of ADMIN_ONLY) {
      expect(catalog).not.toContain(widget);
      expect(roleDefaults).not.toContain(widget);
    }

    const panel = await panelOf(viewer);
    expect(panel).toMatchObject({
      held: { search: true, customizeDashboard: true, openViews: false },
      sections: ["Content"],
      settings: [],
      create: ["pages", "articles", "media"],
    });
    expect(panel.entries).not.toContain("playground");

    const found = await request("/admin-kit/search?q=admin-kit-", viewer);
    expect(found).toEqual({ status: 200, body: { groups: [] } });
  });

  it("gives an editor the sandbox and the site globals, and still nothing reserved for admins", async () => {
    const viewer = await viewerWith("editor", ["editor"]);

    const { catalog } = await widgetsOf(viewer);
    for (const widget of ADMIN_ONLY) {
      expect(catalog).not.toContain(widget);
    }
    const panel = await panelOf(viewer);
    expect(panel).toMatchObject({
      held: { openViews: false },
      sections: ["Content"],
      settings: ["settings-global-header", "settings-global-footer"],
    });
    expect(panel.entries).toContain("playground");
  });

  it("gives an admin the reserved widgets, sections, settings and user search", async () => {
    const viewer = await viewerWith("admin", ["admin"]);

    expect((await widgetsOf(viewer)).catalog).toEqual(expect.arrayContaining(ADMIN_ONLY));
    expect(await panelOf(viewer)).toMatchObject({
      held: { search: true, customizeDashboard: true, openViews: true },
      sections: ["Content", "Administration"],
      settings: ["settings-users", "settings-global-header", "settings-global-footer"],
      create: ["pages", "articles", "media", "users"],
    });
    const found = await request("/admin-kit/search?q=admin-kit-admin", viewer);
    expect(JSON.stringify(found.body)).toContain("admin-kit-admin@dev.local");
  });
});

describe("the seed's scheduled publish", () => {
  it("replaces its own job on the next run and leaves every other one", async () => {
    const { payload } = ctx;
    const user = await payload.create({
      collection: "users",
      data: { email: "admin-kit-seed@dev.local", password: PASSWORD, roles: ["admin"], title: "S" },
    });
    const page = await payload.create({
      collection: "pages",
      data: { title: "Seeded page" } as never,
      draft: true,
    });
    const theirs = await payload.jobs.queue({
      task: "schedulePublish",
      waitUntil: new Date(Date.now() + 3_600_000),
      input: {
        type: "publish",
        doc: { relationTo: "pages", value: page.id },
        user: { relationTo: "users", value: user.id },
      },
    });
    const times = async () => {
      const { docs } = await payload.find({
        collection: "payload-jobs",
        where: { taskSlug: { equals: "schedulePublish" } },
        sort: "id",
      });
      return docs.map(({ waitUntil }) => waitUntil);
    };

    await schedulePublish(payload, page, user);
    const first = await times();
    await schedulePublish(payload, page, user);
    const second = await times();

    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    expect(second).toContain(theirs.waitUntil);
    expect(second.filter((time) => first.includes(time))).toEqual([theirs.waitUntil]);
  });
});
