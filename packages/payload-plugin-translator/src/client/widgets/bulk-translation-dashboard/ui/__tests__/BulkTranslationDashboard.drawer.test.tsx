// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const DRAWER = vi.hoisted(() => ({ context: {} as { isInDrawer?: boolean } }));

vi.mock("@payloadcms/ui", () => ({ useListDrawerContext: () => DRAWER.context }));
vi.mock("../BulkPanelHost.js", () => ({ BulkPanelHost: () => <p>the bulk panel</p> }));

const BulkTranslationDashboard = (await import("../BulkTranslationDashboard.js")).default;

const SHOWN = {
  collection: "pages",
  labels: { singular: null, plural: null },
  locales: [],
  defaultLocale: undefined,
};

afterEach(cleanup);

describe("where the bulk widget is off in the browser", () => {
  it("renders nothing in the relationship 'choose' drawer", () => {
    DRAWER.context = { isInDrawer: true };

    const { container } = render(<BulkTranslationDashboard {...SHOWN} />);

    expect(container.innerHTML).toBe("");
  });

  it("renders the panel host in the collection list", () => {
    DRAWER.context = {};

    const { container } = render(<BulkTranslationDashboard {...SHOWN} />);

    expect(container.textContent).toBe("the bulk panel");
  });
});
