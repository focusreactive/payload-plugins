import type { WidgetServerProps } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

const queries = vi.hoisted(() => ({
  listWorkflowInstances: vi.fn(),
  workflowBoards: vi.fn(),
}));

vi.mock("@payloadcms/ui", () => ({ Link: () => null, Pill: () => null }));
vi.mock("../src/server/queries.js", () => queries);
vi.mock("../src/server/operations.js", () => ({ settingsOf: () => ({ workflows: [] }) }));

const { WorkflowsWidget } = await import("../src/components/widget/WorkflowsWidget.js");

const user = { id: "u1", collection: "users" };

// 3.84.1 hands a widget these props and no top-level `user`.
const propsWith = (reqUser: unknown) =>
  ({
    cookies: new Map(),
    locale: undefined,
    permissions: {},
    widgetData: {},
    widgetSlug: "workflows-plugin",
    req: {
      user: reqUser,
      i18n: { t: (key: string) => key, language: "en" },
      payload: {
        config: { routes: { admin: "/admin" }, admin: { user: "users" } },
        collections: {},
      },
    },
  }) as unknown as WidgetServerProps;

describe("WorkflowsWidget", () => {
  beforeEach(() => {
    queries.listWorkflowInstances.mockResolvedValue({ docs: [], totalDocs: 0 });
    queries.workflowBoards.mockResolvedValue({ boards: [], unshown: 0 });
  });

  it("renders for the user on the request", async () => {
    const element = await WorkflowsWidget(propsWith(user));
    expect(element).not.toBeNull();
    expect(queries.listWorkflowInstances).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ user })
    );
  });

  it("renders nothing without a signed-in user on the request", async () => {
    expect(await WorkflowsWidget(propsWith(null))).toBeNull();
  });
});
