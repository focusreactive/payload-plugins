// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VariantsField } from "../../src/admin/components/VariantsField";

interface Rights {
  createVariant: boolean;
  splitTraffic: boolean;
  update: boolean;
  create: boolean;
  delete: boolean;
}

const ALL: Rights = {
  createVariant: true,
  splitTraffic: true,
  update: true,
  create: true,
  delete: true,
};
const NONE: Rights = {
  createVariant: false,
  splitTraffic: false,
  update: false,
  create: false,
  delete: false,
};

const { rights } = vi.hoisted(() => ({ rights: { current: {} as Rights } }));

vi.mock("@payloadcms/ui", () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
  ConfirmationModal: () => null,
  Pill: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Popup: ({ render: renderMenu }: { render: (args: { close: () => void }) => ReactNode }) => (
    <div>{renderMenu({ close: () => undefined })}</div>
  ),
  PopupList: {
    ButtonGroup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    Button: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
  },
  toast: { error: vi.fn(), success: vi.fn() },
  useAuth: () => ({
    user: { id: 1 },
    permissions: {
      collections: {
        pages: {
          ...(rights.current.create && { create: true }),
          ...(rights.current.delete && { delete: true }),
        },
      },
    },
  }),
  useConfig: () => ({ config: { serverURL: "", routes: { api: "/api" } } }),
  useDocumentDrawer: () => [() => null, null, { openDrawer: vi.fn(), closeDrawer: vi.fn() }],
  useDocumentInfo: () => ({
    id: 1,
    collectionSlug: "pages",
    hasSavePermission: rights.current.update,
  }),
  useField: () => ({ value: null, setValue: vi.fn() }),
  useModal: () => ({ openModal: vi.fn() }),
}));

const answer = (body: unknown) => Promise.resolve(Response.json(body));

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url.endsWith("/ab/capabilities")
        ? answer({
            createVariant: rights.current.createVariant,
            splitTraffic: rights.current.splitTraffic,
          })
        : answer({ docs: [{ id: 2, title: "Variant B", slug: "home--b", _abPassPercentage: 30 }] })
    )
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderField = async (held: Rights) => {
  rights.current = held;
  render(<VariantsField />);
  await screen.findByText("Variant B");
};

describe("VariantsField", () => {
  it("shows a running test read-only to a user without the plugin's capabilities", async () => {
    await renderField({ ...NONE, update: true });
    expect(screen.getByText("30%")).toBeTruthy();
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.queryByText("Add variant")).toBeNull();
    expect(screen.queryByText("Stop test")).toBeNull();
    expect(screen.queryByText("Delete variant")).toBeNull();
  });

  it("keeps the split read-only without splitTraffic, even for a user who may add variants", async () => {
    await renderField({ ...ALL, splitTraffic: false });
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getByText("Add variant")).toBeTruthy();
  });

  it("offers no variant to a user who holds createVariant but may not update the page", async () => {
    await renderField({ ...ALL, update: false });
    expect(screen.queryByText("Add variant")).toBeNull();
    expect(screen.queryByRole("spinbutton")).toBeNull();
  });

  it("offers every control to a user with every capability and right", async () => {
    await renderField(ALL);
    expect(screen.getByRole("spinbutton")).toBeTruthy();
    expect(screen.getByText("Add variant")).toBeTruthy();
    expect(screen.getByText("Stop test")).toBeTruthy();
    expect(screen.getByText("Delete variant")).toBeTruthy();
  });
});

describe("VariantsField without a running test", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        url.endsWith("/ab/capabilities")
          ? answer({ createVariant: rights.current.createVariant, splitTraffic: false })
          : answer({ docs: [] })
      )
    );
  });

  it("renders nothing for a user who may not create a variant", async () => {
    rights.current = { ...NONE, update: true };
    const { container } = render(<VariantsField />);
    await vi.waitFor(() => expect(container.innerHTML).toBe(""));
  });
});
