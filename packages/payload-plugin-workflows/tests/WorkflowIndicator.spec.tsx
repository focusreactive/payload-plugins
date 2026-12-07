// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkflowIndicator } from "../src/components/document/WorkflowIndicator.js";
import type { WorkflowState } from "../src/server/queries.js";

vi.mock("@payloadcms/ui", () => ({
  Button: ({ children, "aria-label": label }: { children: ReactNode; "aria-label"?: string }) => (
    <button aria-label={label} type="button">
      {children}
    </button>
  ),
  CheckIcon: () => null,
  Drawer: () => null,
  toast: { error: vi.fn(), success: vi.fn() },
  useAuth: () => ({ user: { id: 1 } }),
  useConfig: () => ({
    config: { routes: { api: "/api" }, admin: { user: "users" } },
    getEntityConfig: () => undefined,
  }),
  useDocumentInfo: () => ({ id: 7, collectionSlug: "pages", lastUpdateTime: 0 }),
  useDrawerSlug: (slug: string) => slug,
  useModal: () => ({ openModal: vi.fn(), closeModal: vi.fn(), isModalOpen: () => false }),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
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
  cleanup();
  vi.unstubAllGlobals();
});

describe("WorkflowIndicator", () => {
  it("shows the workflow button to a user with the view capability", async () => {
    serve(true);
    render(<WorkflowIndicator />);
    expect(await screen.findByRole("button")).toBeTruthy();
  });

  it("renders nothing and reads no state for a user without the view capability", async () => {
    const fetch = serve(false);
    render(<WorkflowIndicator />);
    await settle();
    expect(screen.queryByRole("button")).toBeNull();
    expect(fetch.mock.calls.map(([url]) => url)).not.toContainEqual(
      expect.stringContaining("/workflows/state")
    );
  });
});
