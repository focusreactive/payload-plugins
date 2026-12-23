// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NewFromPageTemplate } from "../../src/components/pageTemplates/NewFromPageTemplate";

type Select = (selected: { collectionSlug: string; doc: { id: number | string } }) => void;

const { auth, drawer, listDrawerContext, router } = vi.hoisted(() => ({
  auth: { permissions: { collections: {} as Record<string, { create?: true; read?: true }> } },
  drawer: {
    options: undefined as unknown,
    select: undefined as Select | undefined,
    closeDrawer: vi.fn(),
    openDrawer: vi.fn(),
  },
  listDrawerContext: { isInDrawer: false },
  router: { push: vi.fn() },
}));

vi.mock("@payloadcms/ui", () => ({
  PopupList: {
    Button: ({ children, onClick }: { children: string; onClick: () => void }) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
  },
  useAuth: () => auth,
  useConfig: () => ({ config: { routes: { admin: "/cms" } } }),
  useListDrawer: (options: unknown) => {
    drawer.options = options;
    return [
      ({ onSelect }: { onSelect: Select }) => {
        drawer.select = onSelect;
        return null;
      },
      null,
      { openDrawer: drawer.openDrawer, closeDrawer: drawer.closeDrawer },
    ];
  },
  useListDrawerContext: () => listDrawerContext,
  useRouteTransition: () => ({ startRouteTransition: (navigate: () => void) => navigate() }),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

vi.mock("../../src/components/pageTemplates/usePageTemplatesConfig", () => ({
  usePageTemplatesConfig: () => ({ slug: "page-templates", collections: { pages: [] } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const render = (collections: Record<string, { create?: true; read?: true }>) => {
  auth.permissions.collections = collections;
  container = document.createElement("div");
  root = createRoot(container);
  act(() => root.render(<NewFromPageTemplate collectionSlug="pages" />));
};

const ALLOWED = { pages: { create: true }, "page-templates": { read: true } } as const;

beforeEach(() => {
  vi.clearAllMocks();
  drawer.select = undefined;
  listDrawerContext.isInDrawer = false;
});

afterEach(() => {
  act(() => root.unmount());
});

describe("New from page template", () => {
  it("is hidden from a user who may not create documents of the collection", () => {
    render({ "page-templates": { read: true } });

    expect(container.innerHTML).toBe("");
  });

  it("is hidden from a user who may not read page templates", () => {
    render({ pages: { create: true } });

    expect(container.innerHTML).toBe("");
  });

  it("is hidden inside a list drawer", () => {
    listDrawerContext.isInDrawer = true;

    render(ALLOWED);

    expect(container.innerHTML).toBe("");
  });

  it("lists only the templates of the collection", () => {
    render(ALLOWED);

    expect(drawer.options).toEqual({
      collectionSlugs: ["page-templates"],
      filterOptions: { "page-templates": { collection: { equals: "pages" } } },
    });
    act(() => container.querySelector("button")?.click());
    expect(drawer.openDrawer).toHaveBeenCalledOnce();
  });

  it("opens the create view with the chosen template", () => {
    render(ALLOWED);

    act(() => drawer.select?.({ collectionSlug: "page-templates", doc: { id: 12 } }));

    expect(drawer.closeDrawer).toHaveBeenCalledOnce();
    expect(router.push).toHaveBeenCalledWith("/cms/collections/pages/create?pageTemplate=12");
  });
});
