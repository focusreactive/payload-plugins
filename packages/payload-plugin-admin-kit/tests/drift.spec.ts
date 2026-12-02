import type { SanitizedConfig } from "payload";
import { describe, expect, it } from "vitest";

import { withGallery } from "../src/dashboard/config.js";
import { assertSidebarPlacement, checkSidebarPlacement } from "../src/drift.js";
import type { AdminKitOptions } from "../src/types.js";

const configWith = (
  adminKit: AdminKitOptions,
  collections: { slug: string; admin?: { hidden?: unknown } }[] = [],
  globals: { slug: string; admin?: { hidden?: unknown } }[] = []
) =>
  ({
    custom: { adminKit },
    collections: [
      { slug: "pages" },
      { slug: "payload-preferences", admin: { hidden: true } },
      ...collections,
    ],
    globals: [{ slug: "header" }, ...globals],
  }) as unknown as SanitizedConfig;

const sidebar = (extra: AdminKitOptions["sidebar"] = { sections: [] }): AdminKitOptions => ({
  sidebar: {
    ...extra,
    sections: [
      { groups: [{ label: "Site", entries: [{ collection: "pages" }, { global: "header" }] }] },
      ...extra.sections,
    ],
  },
});

describe("sidebar placement", () => {
  it("names an unplaced collection and how to fix it", () => {
    const config = configWith(sidebar(), [{ slug: "events" }]);

    expect(checkSidebarPlacement(config)).toEqual({ unplaced: ["events"] });
    expect(() => assertSidebarPlacement(config)).toThrow(
      /"events" is not in the sidebar.*sidebar\.sections or add it to sidebar\.hidden/u
    );
  });

  it("names an unplaced global", () => {
    expect(checkSidebarPlacement(configWith(sidebar(), [], [{ slug: "footer" }]))).toEqual({
      unplaced: ["footer"],
    });
  });

  it("passes when the slug is in hidden", () => {
    const config = configWith(sidebar({ sections: [], hidden: ["events"] }), [{ slug: "events" }]);

    expect(() => assertSidebarPlacement(config)).not.toThrow();
  });

  it("skips entities Payload hides from the admin", () => {
    expect(checkSidebarPlacement(configWith(sidebar()))).toEqual({ unplaced: [] });
  });

  it("asks for an entity whose admin.hidden is a function to be placed or hidden", () => {
    const config = configWith(sidebar(), [{ slug: "secrets", admin: { hidden: () => true } }]);

    expect(checkSidebarPlacement(config)).toEqual({ unplaced: ["secrets"] });
  });

  it("counts a queue's collection as placed", () => {
    const config = configWith(
      {
        ...sidebar({ sections: [{ groups: [{ label: "Work", entries: [{ queue: "review" }] }] }] }),
        queues: { review: { collection: "events", preset: "In review", label: "In review" } },
      },
      [{ slug: "events" }]
    );

    expect(checkSidebarPlacement(config)).toEqual({ unplaced: [] });
  });

  it("names a configured view that no sidebar entry uses", () => {
    const config = configWith({
      ...sidebar(),
      views: { reports: { path: "/reports", Component: "./R#R", label: "Reports", roles: [] } },
    });

    expect(checkSidebarPlacement(config)).toEqual({ unplaced: ["view:reports"] });
    expect(() => assertSidebarPlacement(config)).toThrow(
      /view "reports" is not in the sidebar.*sidebar\.sections/u
    );
  });

  it("names a view and a collection together", () => {
    const config = configWith(
      {
        ...sidebar(),
        views: { reports: { path: "/reports", Component: "./R#R", label: "Reports", roles: [] } },
      },
      [{ slug: "events" }]
    );

    expect(() => assertSidebarPlacement(config)).toThrow(
      /"events", view "reports" are not in the sidebar/u
    );
  });

  it("counts a view with a { view } entry as placed", () => {
    const config = configWith({
      ...sidebar({
        sections: [{ groups: [{ label: "Team", entries: [{ view: "reports" }] }] }],
      }),
      views: { reports: { path: "/reports", Component: "./R#R", label: "Reports", roles: [] } },
    });

    expect(checkSidebarPlacement(config)).toEqual({ unplaced: [] });
  });

  it("counts the widget gallery as placed, because the sidebar pins its link", () => {
    const config = configWith(
      withGallery({
        ...sidebar(),
        dashboard: { widgets: {}, layouts: { default: [] }, gallery: { roles: ["admin"] } },
      })
    );

    expect(checkSidebarPlacement(config)).toEqual({ unplaced: [] });
  });

  it("passes when there is no sidebar option", () => {
    expect(() => assertSidebarPlacement(configWith({}, [{ slug: "events" }]))).not.toThrow();
  });
});
