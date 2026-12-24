import type { Config, SanitizedConfig, TypedUser } from "payload";
import { describe, expect, it, vi } from "vitest";

import { loginRedirect, viewAccess } from "../src/views/access";
import { applyViews } from "../src/views/config";
import type { AdminKitOptions } from "../src/types";

vi.mock("next/navigation.js", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
const gate = vi.hoisted(() => ({ opensViews: true }));
vi.mock("../src/capabilities", () => ({ holds: async () => gate.opensViews }));
vi.mock("@payloadcms/next/templates", () => ({ DefaultTemplate: () => null }));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: (args: unknown) => args,
}));

const team = {
  path: "/team-overview",
  Component: { path: "/components/Team", exportName: "TeamOverview" },
  label: "Team",
  roles: ["admin"],
  icon: "/components/icons#Team",
} satisfies NonNullable<AdminKitOptions["views"]>[string];

const user = { id: 1, collection: "users" } as unknown as TypedUser;

describe("applyViews", () => {
  it("registers each view as an exact admin route through ProtectedView", () => {
    const config = applyViews(
      {
        admin: { components: { views: { own: { Component: "./Own", path: "/own" } } } },
      } as unknown as Config,
      {
        views: { team },
      }
    );

    expect(config.admin?.components?.views).toEqual({
      own: { Component: "./Own", path: "/own" },
      "admin-kit-team": {
        path: "/team-overview",
        exact: true,
        Component: {
          path: "@focus-reactive/payload-plugin-admin-kit/rsc#ProtectedView",
          serverProps: { viewKey: "team" },
        },
      },
    });
  });

  it("throws when an existing view already serves the path", () => {
    const config = {
      admin: { components: { views: { analytics: { Component: "./A#A", path: "/analytics" } } } },
    } as unknown as Config;

    expect(() =>
      applyViews(config, { views: { reports: { ...team, path: "/analytics" } } })
    ).toThrow(
      'admin-kit: view "reports" cannot use the path "/analytics": admin.components.views.analytics already serves it.'
    );
  });

  it("throws when the host already registered a view under the kit's generated key", () => {
    const config = {
      admin: {
        components: { views: { "admin-kit-team": { Component: "./T#T", path: "/other" } } },
      },
    } as unknown as Config;

    expect(() => applyViews(config, { views: { team } })).toThrow(
      'admin-kit: view "team" cannot be registered: admin.components.views.admin-kit-team already exists.'
    );
  });

  it("adds the view component and icon to admin.dependencies, keyed and with the export in the path", () => {
    const config = applyViews(
      { admin: { dependencies: { own: { path: "./x", type: "component" } } } } as unknown as Config,
      {
        views: { team },
      }
    );

    expect(config.admin?.dependencies).toEqual({
      own: { path: "./x", type: "component" },
      "admin-kit:/components/Team#TeamOverview": {
        path: "/components/Team#TeamOverview",
        type: "component",
      },
      "admin-kit:/components/icons#Team": { path: "/components/icons#Team", type: "component" },
    });
  });

  it("leaves the config alone with no views", () => {
    const config = {} as Config;

    expect(applyViews(config, {})).toBe(config);
  });

  it("throws on two views with one path", () => {
    expect(() => applyViews({} as Config, { views: { team, again: { ...team } } })).toThrow(
      /"team" and "again" both use the path "\/team-overview"/u
    );
  });

  it.each(["/", "/collections/pages", "/globals/header", "/login", "/browse-by-folder"] as const)(
    "throws on the reserved path %s",
    (path) => {
      expect(() => applyViews({} as Config, { views: { team: { ...team, path } } })).toThrow(
        /cannot use the path/u
      );
    }
  );

  it("throws on a customised admin route", () => {
    expect(() =>
      applyViews({ admin: { routes: { login: "/sign-in" } } } as unknown as Config, {
        views: { team: { ...team, path: "/sign-in" } },
      })
    ).toThrow(/one of admin\.routes/u);
  });
});

describe("viewAccess", () => {
  const allowed = ["admin"];
  const opensViews = true;

  it("sends a visitor without a user to the login", () => {
    expect(
      viewAccess({ user: null, canAccessAdmin: false, opensViews, viewerRoles: [], allowed })
    ).toBe("login");
  });

  it("refuses a signed-in user Payload keeps out of the admin, even with an allowed role", () => {
    expect(
      viewAccess({ user, canAccessAdmin: false, opensViews, viewerRoles: ["admin"], allowed })
    ).toBe("unauthorized");
  });

  it("refuses a role outside the view's roles", () => {
    expect(
      viewAccess({ user, canAccessAdmin: true, opensViews, viewerRoles: ["author"], allowed })
    ).toBe("refuse");
  });

  it("refuses an allowed role without the openViews capability", () => {
    expect(
      viewAccess({
        user,
        canAccessAdmin: true,
        opensViews: false,
        viewerRoles: ["admin"],
        allowed,
      })
    ).toBe("refuse");
  });

  it("renders for an allowed role", () => {
    expect(
      viewAccess({
        user,
        canAccessAdmin: true,
        opensViews,
        viewerRoles: ["author", "admin"],
        allowed,
      })
    ).toBe("render");
  });
});

describe("loginRedirect", () => {
  it("uses the configured login route and an encoded redirect under the admin route", () => {
    const config = {
      routes: { admin: "/cms" },
      admin: { routes: { login: "/sign-in" } },
    } as unknown as SanitizedConfig;

    expect(loginRedirect(config, "/team-overview")).toBe(
      "/cms/sign-in?redirect=%2Fcms%2Fteam-overview"
    );
  });
});

describe("ProtectedView", () => {
  const options: AdminKitOptions = { views: { team } };
  const render = async (viewer: Record<string, unknown> | null, canAccessAdmin = true) => {
    const { ProtectedView } = await import("../src/views/ProtectedView");
    const req = { user: viewer, i18n: { language: "en" } };
    return ProtectedView({
      viewKey: "team",
      initPageResult: {
        locale: undefined,
        permissions: { canAccessAdmin },
        req,
        visibleEntities: { collections: ["pages"], globals: [] },
      },
      params: { segments: ["team-overview"] },
      payload: {
        config: {
          custom: { adminKit: options },
          routes: { admin: "/admin" },
          admin: { routes: { login: "/login", unauthorized: "/unauthorized" } },
        },
        importMap: {},
      },
      searchParams: {},
    } as unknown as Parameters<typeof ProtectedView>[0]);
  };

  it("redirects a visitor without a user to the login with the view under the admin route", async () => {
    await expect(render(null)).rejects.toThrow(
      "redirect:/admin/login?redirect=%2Fadmin%2Fteam-overview"
    );
  });

  it("redirects a user Payload keeps out of the admin to the unauthorized route", async () => {
    await expect(render({ id: 1, role: "admin" }, false)).rejects.toThrow(
      "redirect:/admin/unauthorized"
    );
  });

  it("answers not found to a role outside the view's roles", async () => {
    await expect(render({ id: 1, role: "author" })).rejects.toThrow("notFound");
  });

  it("answers not found to an allowed role without the openViews capability", async () => {
    gate.opensViews = false;
    await expect(render({ id: 1, role: "admin" })).rejects.toThrow("notFound");
    gate.opensViews = true;
  });

  it("renders the view inside the default template with every server prop but viewKey", async () => {
    const element = (await render({ id: 1, role: "admin" })) as unknown as {
      props: {
        visibleEntities: unknown;
        children: { Component: unknown; serverProps: Record<string, unknown> };
      };
    };

    expect(element.props.visibleEntities).toEqual({ collections: ["pages"], globals: [] });
    expect(element.props.children.Component).toEqual(team.Component);
    expect(element.props.children.serverProps).not.toHaveProperty("viewKey");
    expect(element.props.children.serverProps).toHaveProperty("initPageResult");
  });
});
