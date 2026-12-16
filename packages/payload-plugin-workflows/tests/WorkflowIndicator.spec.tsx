// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkflowIndicator } from "../src/components/document/WorkflowIndicator";
import type { WorkflowState } from "../src/server/queries";

const ui = vi.hoisted(() => ({
  events: { mostRecentUpdate: null as unknown },
  auth: { user: { id: 1 } },
  config: {
    config: { routes: { api: "/api" }, admin: { user: "users" } },
    getEntityConfig: () => undefined,
  },
  translation: { t: (key: string) => key, i18n: { language: "en" } },
}));

vi.mock("@payloadcms/ui", () => ({
  Drawer: () => null,
  toast: { error: vi.fn(), success: vi.fn() },
  useAuth: () => ui.auth,
  useConfig: () => ui.config,
  useDocumentEvents: () => ({ ...ui.events }),
  useDrawerSlug: (slug: string) => slug,
  useModal: () => ({ openModal: vi.fn(), closeModal: vi.fn(), isModalOpen: () => false }),
  useTranslation: () => ui.translation,
}));

const STATE: WorkflowState = {
  instances: [],
  available: [{ name: "review", title: "Review", stages: [] }],
};

const serve = (view: boolean) => {
  const fetch = vi.fn((url: string) => {
    if (url.startsWith("/api/workflows/capabilities")) {
      return Promise.resolve(Response.json({ view, start: view, fire: view, abort: view }));
    }
    if (url.startsWith("/api/workflows/state")) {
      return Promise.resolve(
        view
          ? Response.json(STATE)
          : Response.json({ errors: [{ message: "Forbidden" }] }, { status: 403 })
      );
    }
    return Promise.resolve(Response.json({ docs: [] }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

afterEach(() => {
  ui.events.mostRecentUpdate = null;
  cleanup();
  vi.unstubAllGlobals();
});

describe("WorkflowIndicator", () => {
  it("shows the workflow button to a user with the view capability", async () => {
    serve(true);
    render(<WorkflowIndicator collection="pages" id="7" />);
    expect(await screen.findByRole("button")).toBeTruthy();
  });

  it("renders nothing and reads no state for a user without the view capability", async () => {
    const fetch = serve(false);
    render(<WorkflowIndicator collection="pages" id="7" />);
    await settle();
    expect(screen.queryByRole("button")).toBeNull();
    expect(fetch.mock.calls.map(([url]) => url)).not.toContainEqual(
      expect.stringContaining("/workflows/state")
    );
  });

  it("reads the state again when this document is saved, not when another one is", async () => {
    const fetch = serve(true);
    const { rerender } = render(<WorkflowIndicator collection="pages" id="7" />);
    await screen.findByRole("button");
    const reads = () =>
      fetch.mock.calls.filter(([url]) => url.startsWith("/api/workflows/state")).length;
    const before = reads();
    ui.events.mostRecentUpdate = {
      entitySlug: "pages",
      id: 8,
      updatedAt: "1",
      operation: "update",
    };
    rerender(<WorkflowIndicator collection="pages" id="7" />);
    await settle();
    expect(reads()).toBe(before);
    ui.events.mostRecentUpdate = {
      entitySlug: "pages",
      id: 7,
      updatedAt: "2",
      operation: "update",
    };
    rerender(<WorkflowIndicator collection="pages" id="7" />);
    await settle();
    expect(reads()).toBe(before + 1);
  });
});
