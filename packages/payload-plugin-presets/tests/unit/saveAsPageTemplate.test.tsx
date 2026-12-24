// @vitest-environment jsdom
import { act, type ChangeEvent, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SaveAsPageTemplate } from "../../src/components/pageTemplates/SaveAsPageTemplate";

type Rights = { create?: true; update?: true };

const { auth, documentInfo, localization, modal, templateFields, toast } = vi.hoisted(() => ({
  auth: { permissions: { collections: {} as Record<string, Rights> } },
  documentInfo: {
    current: { id: 7, collectionSlug: "pages" } as {
      id?: number;
      collectionSlug: string;
      savedDocumentData?: Record<string, unknown>;
    },
  },
  localization: { current: false as false | { locales: { code: string }[] } },
  templateFields: { current: [] as { name: string }[] },
  modal: { openModal: vi.fn(), closeModal: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@payloadcms/ui", () => ({
  Button: ({
    children,
    disabled,
    onClick,
  }: {
    children: ReactNode;
    disabled?: boolean;
    onClick: () => void;
  }) => (
    <button type="button" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  FullscreenModal: ({ children }: { children: ReactNode }) => (
    <div data-modal="above-drawers">{children}</div>
  ),
  Modal: ({ children }: { children: ReactNode }) => <div data-modal="plain">{children}</div>,
  PopupList: {
    Button: ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
  },
  SelectInput: ({
    options,
    onChange,
  }: {
    options: { label: string; value: string }[];
    onChange: (option: { value: string } | null) => void;
  }) => (
    <select
      aria-label="overwritten"
      onChange={(event) => onChange(event.target.value ? { value: event.target.value } : null)}
    >
      <option value="" />
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
  TextInput: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  }) => <input aria-label="name" value={value} onChange={onChange} />,
  toast,
  useAuth: () => auth,
  useConfig: () => ({
    config: { localization: localization.current, routes: { api: "/api" } },
    getEntityConfig: ({ collectionSlug }: { collectionSlug: string }) =>
      collectionSlug === "page-templates" ? { fields: templateFields.current } : undefined,
  }),
  useDocumentInfo: () => documentInfo.current,
  useLocale: () => ({ code: "es" }),
  useModal: () => modal,
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, string>) =>
      vars ? `${key}(${Object.values(vars).join(",")})` : key,
  }),
}));

vi.mock("../../src/components/pageTemplates/usePageTemplatesConfig", () => ({
  usePageTemplatesConfig: () => ({
    slug: "page-templates",
    collections: { pages: [{ path: "layout", localizedAt: null, blockSlugs: ["text"] }] },
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOCUMENT = { id: 7, layout: [{ id: "r1", blockType: "text" }] };

const TEMPLATES = { docs: [{ id: 3, name: "Home" }] };

const json = (body: unknown, status = 200) => Response.json(body, { status });

const served = { document: DOCUMENT as Record<string, unknown> };

const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url.startsWith("/api/page-templates?") && init?.method === undefined) return json(TEMPLATES);
  if (url.startsWith("/api/pages/7")) return json(served.document);
  if (init?.method === "PATCH") return json({ doc: { id: 3 } });
  return json({ doc: { id: 9 } }, 201);
});

let root: Root;
let container: HTMLDivElement;

const render = async (rights: Rights) => {
  auth.permissions.collections = { "page-templates": rights };
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => root.render(<SaveAsPageTemplate />));
};

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const button = (label: string) =>
  [...container.querySelectorAll("button")].find((candidate) => candidate.textContent === label);

const click = async (label: string) => {
  await act(async () => button(label)?.click());
  await settle();
};

const change = async (element: HTMLInputElement | HTMLSelectElement | null, value: string) => {
  const prototype = Object.getPrototypeOf(element) as object;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  await act(async () => {
    setter?.call(element, value);
    element?.dispatchEvent(
      new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })
    );
  });
};

const listCall = () =>
  fetchMock.mock.calls
    .map(([url]) => decodeURIComponent(url))
    .find((url) => url.startsWith("/api/page-templates?"));

const nameInput = () => container.querySelector("input");

const writeCall = () => fetchMock.mock.calls.find(([, init]) => init?.method !== undefined);

beforeEach(() => {
  vi.clearAllMocks();
  documentInfo.current = { id: 7, collectionSlug: "pages" };
  localization.current = false;
  templateFields.current = [{ name: "name" }];
  served.document = DOCUMENT;
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe("Save as page template", () => {
  it("is not offered while the document is being created", async () => {
    documentInfo.current = { collectionSlug: "pages" };

    await render({ create: true });

    expect(container.innerHTML).toBe("");
  });

  it("is not offered to a user who may not create page templates", async () => {
    await render({ update: true });

    expect(container.innerHTML).toBe("");
  });

  it("saves the blocks of the saved document as a new template", async () => {
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(container.querySelector("input"), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(fetchMock).toHaveBeenCalledWith("/api/pages/7?depth=0&draft=true", expect.anything());
    const [url, init] = writeCall() ?? [];
    expect(url).toBe("/api/page-templates");
    expect(init?.method).toBe("post");
    expect(JSON.parse(String(init?.body))).toEqual({
      name: "Landing",
      collection: "pages",
      content: { layout: [{ blockType: "text" }] },
    });
    expect(toast.success).toHaveBeenCalledWith("presetsPlugin:pageTemplates:saved(Landing)");
    expect(modal.closeModal).toHaveBeenCalled();
  });

  it("does not list templates to overwrite for a user who may not update them", async () => {
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");

    expect(container.querySelector("select")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("overwrites only the content of a chosen template", async () => {
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(container.querySelector("select"), "3");
    await click("presetsPlugin:pageTemplates:save");

    const [url, init] = writeCall() ?? [];
    expect(url).toBe("/api/page-templates/3");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({
      content: { layout: [{ blockType: "text" }] },
    });
    expect(toast.success).toHaveBeenCalledWith("presetsPlugin:pageTemplates:saved(Home)");
  });

  it("reads every locale when localization is on", async () => {
    localization.current = { locales: [{ code: "en" }, { code: "es" }] };
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(container.querySelector("input"), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pages/7?depth=0&draft=true&locale=all",
      expect.anything()
    );
  });

  it("reports the server message when saving fails", async () => {
    fetchMock.mockImplementationOnce(async () => json(DOCUMENT));
    fetchMock.mockImplementationOnce(async () => json({ errors: [{ message: "Forbidden" }] }, 403));
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(container.querySelector("input"), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(toast.error).toHaveBeenCalledWith("presetsPlugin:pageTemplates:saveFailed(Forbidden)");
    expect(modal.closeModal).not.toHaveBeenCalled();
  });

  it("opens its modal above the drawers the document is in", async () => {
    await render({ create: true });

    expect(container.querySelector('[data-modal="above-drawers"]')).not.toBeNull();
    expect(container.querySelector('[data-modal="plain"]')).toBeNull();
  });

  it("opens its modal under a slug of its own document", async () => {
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");

    expect(modal.openModal).toHaveBeenCalledWith("presets-save-page-template-pages-7");
  });

  it("shows the name of the template being overwritten", async () => {
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await change(container.querySelector("select"), "3");

    expect(nameInput()?.value).toBe("Home");
  });

  it("returns to a new template when the choice is cleared", async () => {
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await change(container.querySelector("select"), "3");
    await change(container.querySelector("select"), "");
    await click("presetsPlugin:pageTemplates:save");

    const [url, init] = writeCall() ?? [];
    expect(nameInput()?.value).toBe("Landing");
    expect(url).toBe("/api/page-templates");
    expect(init?.method).toBe("post");
  });

  it("starts afresh when opened again", async () => {
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await change(container.querySelector("select"), "3");
    await click("presetsPlugin:pageTemplates:saveMenuItem");

    expect(nameInput()?.value).toBe("");
    expect(button("presetsPlugin:pageTemplates:save")?.disabled).toBe(true);
  });

  it("cannot save a new template without a name", async () => {
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    expect(button("presetsPlugin:pageTemplates:save")?.disabled).toBe(true);
    await change(nameInput(), "   ");

    expect(button("presetsPlugin:pageTemplates:save")?.disabled).toBe(true);
  });

  it("keeps the template with the tenant of the document", async () => {
    templateFields.current = [{ name: "name" }, { name: "tenant" }];
    documentInfo.current = { id: 7, collectionSlug: "pages", savedDocumentData: { tenant: 5 } };
    served.document = { ...DOCUMENT, tenant: 5 };
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(listCall()).toContain("where[tenant][equals]=5");
    const [, init] = writeCall() ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ tenant: 5 });
  });

  it("lists every template to overwrite when templates have no tenant", async () => {
    documentInfo.current = { id: 7, collectionSlug: "pages", savedDocumentData: { tenant: 5 } };
    served.document = { ...DOCUMENT, tenant: 5 };
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");

    expect(listCall()).toBeDefined();
    expect(listCall()).not.toContain("where[tenant]");
    expect(container.querySelector("select")).not.toBeNull();
  });

  it("names the template in the editor's locale when localization is on", async () => {
    localization.current = { locales: [{ code: "en" }, { code: "es" }] };
    await render({ create: true, update: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(listCall()).toContain("locale=es");
    const [url] = writeCall() ?? [];
    expect(url).toBe("/api/page-templates?locale=es");
  });

  it("reports the status when the error is not JSON", async () => {
    fetchMock.mockImplementationOnce(async () => json(DOCUMENT));
    fetchMock.mockImplementationOnce(
      async () => new Response("<html/>", { status: 502, statusText: "Bad Gateway" })
    );
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(toast.error).toHaveBeenCalledWith("presetsPlugin:pageTemplates:saveFailed(Bad Gateway)");
  });

  it("writes nothing when the document cannot be read", async () => {
    fetchMock.mockImplementationOnce(async () => json({ errors: [{ message: "Not Found" }] }, 404));
    await render({ create: true });

    await click("presetsPlugin:pageTemplates:saveMenuItem");
    await change(nameInput(), "Landing");
    await click("presetsPlugin:pageTemplates:save");

    expect(writeCall()).toBeUndefined();
    expect(toast.error).toHaveBeenCalledWith("presetsPlugin:pageTemplates:saveFailed(Not Found)");
    expect(modal.closeModal).not.toHaveBeenCalled();
  });
});
