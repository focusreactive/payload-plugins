// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PageTemplateRowsApplier,
  type PageTemplateRowsApplierProps,
} from "../../src/components/pageTemplates/PageTemplateRowsApplier";

const { form, server, toast } = vi.hoisted(() => ({
  form: {
    addFieldRow: vi.fn(),
    removeFieldRow: vi.fn(),
    getDataByPath: vi.fn((): unknown[] => [{}]),
  },
  server: { getFormState: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

const translation = { t: (key: string) => key };
const documentInfo = { collectionSlug: "pages", docPermissions: { fields: true } };

vi.mock("@payloadcms/ui", () => ({
  toast,
  useDocumentInfo: () => documentInfo,
  useForm: () => form,
  useServerFunctions: () => server,
  useTranslation: () => translation,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STATE = { title: { initialValue: "Hi", value: "Hi", valid: true } };

const APPLIED: PageTemplateRowsApplierProps = {
  name: "Landing",
  rows: { layout: [{ blockType: "hero" }, { blockType: "text" }] },
  schemaPaths: { layout: "pages.layout" },
  skipped: 0,
};

let root: Root;

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const render = async (props: PageTemplateRowsApplierProps) => {
  root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(
      <StrictMode>
        <PageTemplateRowsApplier {...props} />
      </StrictMode>
    );
  });
  await settle();
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/admin/collections/pages/create?pageTemplate=5&tab=x");
});

afterEach(() => {
  act(() => root.unmount());
});

describe("PageTemplateRowsApplier", () => {
  it("builds and adds every row once in strict mode, then forgets the template", async () => {
    server.getFormState.mockResolvedValue({ state: STATE });

    await render(APPLIED);

    expect(server.getFormState).toHaveBeenCalledTimes(2);
    expect(server.getFormState).toHaveBeenCalledWith(
      expect.objectContaining({
        schemaPath: "pages.layout.hero",
        docPermissions: documentInfo.docPermissions,
        signal: expect.any(AbortSignal),
      })
    );
    expect(form.removeFieldRow).toHaveBeenCalledTimes(1);
    expect(form.addFieldRow).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith("presetsPlugin:pageTemplates:applied");
    expect(window.location.search).toBe("?tab=x");
  });

  it("reports a template of another collection without touching the form", async () => {
    await render({ problem: "wrongCollection" });

    expect(toast.error).toHaveBeenCalledWith("presetsPlugin:pageTemplates:wrongCollection");
    expect(server.getFormState).not.toHaveBeenCalled();
    expect(form.removeFieldRow).not.toHaveBeenCalled();
    expect(form.addFieldRow).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?tab=x");
  });

  it("reports a row without form state and leaves the rows alone", async () => {
    server.getFormState.mockResolvedValue({ state: null });

    await render(APPLIED);

    expect(toast.error).toHaveBeenCalledWith("presetsPlugin:pageTemplates:loadFailed");
    expect(form.removeFieldRow).not.toHaveBeenCalled();
    expect(form.addFieldRow).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?tab=x");
  });

  it("stays quiet and aborts the requests once unmounted", async () => {
    let finish: (value: unknown) => void = () => {};
    server.getFormState.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );

    await render(APPLIED);
    const [[{ signal }]] = server.getFormState.mock.calls as [[{ signal: AbortSignal }]];
    act(() => root.unmount());
    await act(async () => {
      finish({ state: STATE });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(signal.aborted).toBe(true);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(form.addFieldRow).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?pageTemplate=5&tab=x");
    root = createRoot(document.createElement("div"));
  });
});
