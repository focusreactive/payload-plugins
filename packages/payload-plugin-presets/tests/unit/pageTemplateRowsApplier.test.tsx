// @vitest-environment jsdom
import { act, StrictMode, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PageTemplateRowsApplier,
  type PageTemplateRowsApplierProps,
} from "../../src/components/pageTemplates/PageTemplateRowsApplier";

const { form, server, toast, toaster } = vi.hoisted(() => ({
  form: {
    addFieldRow: vi.fn(),
    removeFieldRow: vi.fn(),
    getDataByPath: vi.fn((): unknown[] => [{}]),
  },
  server: { getFormState: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
  toaster: { subscribed: false, shown: [] as string[] },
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
  templateId: "5",
  name: "Landing",
  rows: { layout: [{ blockType: "hero" }, { blockType: "text" }] },
  schemaPaths: { layout: "pages.layout" },
  skipped: 0,
};

let root: Root;

const settle = (milliseconds = 0) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
  });

const PAYLOAD_MOUNT_TOAST_DELAY = 100;

function ToasterStandIn() {
  useEffect(() => {
    toaster.subscribed = true;
    return () => {
      toaster.subscribed = false;
    };
  }, []);
  return null;
}

const render = async (props: PageTemplateRowsApplierProps) => {
  root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(
      <StrictMode>
        <PageTemplateRowsApplier {...props} />
        <ToasterStandIn />
      </StrictMode>
    );
  });
  await settle();
};

const shownWhenSubscribed = (message: string) => {
  if (toaster.subscribed) toaster.shown.push(message);
};

beforeEach(() => {
  vi.clearAllMocks();
  toaster.shown = [];
  toast.error.mockImplementation(shownWhenSubscribed);
  toast.success.mockImplementation(shownWhenSubscribed);
  toast.warning.mockImplementation(shownWhenSubscribed);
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
    await render({ templateId: "5", problem: "wrongCollection" });
    await settle(PAYLOAD_MOUNT_TOAST_DELAY);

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

  it("shows its toasts once the toaster of the page is listening", async () => {
    await render({ templateId: "5", problem: "loadFailed" });
    expect(toast.error).not.toHaveBeenCalled();
    await settle(PAYLOAD_MOUNT_TOAST_DELAY);

    expect(toaster.shown).toEqual(["presetsPlugin:pageTemplates:loadFailed"]);
  });

  it("does nothing once the page no longer asks for the template", async () => {
    window.history.replaceState(null, "", "/admin/collections/pages/create?tab=x");
    server.getFormState.mockResolvedValue({ state: STATE });

    await render(APPLIED);
    act(() => root.unmount());
    await render({ templateId: "5", problem: "loadFailed" });
    await settle(PAYLOAD_MOUNT_TOAST_DELAY);

    expect(server.getFormState).not.toHaveBeenCalled();
    expect(form.addFieldRow).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("does nothing while the page asks for another template", async () => {
    window.history.replaceState(null, "", "/admin/collections/pages/create?pageTemplate=6");
    server.getFormState.mockResolvedValue({ state: STATE });

    await render(APPLIED);

    expect(server.getFormState).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?pageTemplate=6");
  });
});
