import type { FormState } from "payload";
import type { Root } from "react-dom/client";

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OpenFormAnnouncer } from "../../src/admin/openField/OpenFormAnnouncer";
import { VisualEditingBridgeProvider } from "../../src/admin/VisualEditingBridgeProvider";

const admin = vi.hoisted(() => ({
  documentInfo: { globalSlug: "global-why-us" },
  formState: { items: { rows: [{ id: "r1" }] } } as unknown as FormState,
}));

vi.mock("@payloadcms/ui", () => ({
  useTranslation: () => ({ i18n: { language: "en", translations: {} } }),
  useConfig: () => ({
    config: { routes: { api: "/api" }, serverURL: "" },
    getEntityConfig: () => null,
  }),
  useDocumentInfo: () => admin.documentInfo,
  useFormBackgroundProcessing: () => false,
  useFormProcessing: () => false,
  useFormModified: () => false,
  useForm: () => ({ getFields: () => admin.formState }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const WALK_MS = 1000;
const VALUE_LOADS_MS = 1500;
const VALUE_NEVER_LOADS_MS = 4000;

const FILLED_UPLOAD = `
  <div class="upload-relationship-details">
    <div class="upload-relationship-details__imageAndDetails">
      <img class="upload-relationship-details__thumbnail" alt="" src="/media/team.jpg" />
      <div class="upload-relationship-details__details">
        <p class="upload-relationship-details__filename">
          <a href="/media/team.jpg" target="_blank">team.jpg</a>
        </p>
      </div>
    </div>
    <div class="upload-relationship-details__actions">
      <button type="button" class="btn btn--style-icon-label upload-relationship-details__edit">Edit</button>
      <button type="button" class="btn btn--style-icon-label upload-relationship-details__remove">Remove</button>
    </div>
  </div>
`;

const EMPTY_UPLOAD = `
  <div class="dropzone">
    <div class="upload__dropzoneContent">
      <div class="upload__dropzoneContent__buttons">
        <button type="button" class="btn btn--style-pill upload__createNewToggler">Create New</button>
        <span class="upload__dropzoneContent__orText">or</span>
        <button type="button" class="btn btn--style-pill upload__listToggler">Choose from existing</button>
      </div>
      <p class="upload__dragAndDropText">or drag and drop a file</p>
    </div>
  </div>
`;

const LOADING_UPLOAD = '<div class="shimmer-effect"></div>';

const PAYLOAD_LABEL = '<label class="field-label" for="field-items__0__image">Image</label>';

const LABEL_WITH_A_COMMENT_BUTTON = `
  <div class="flex items-center gap-1.5 group">
    <label class="field-label" for="field-items__0__image">Image</label>
    <div class="relative flex items-center">
      <button type="button" class="comment-button" title="Add comment">+</button>
    </div>
  </div>
`;

const originalLocation = window.location;

let root: Root | null = null;

const renderAdminWithUploadField = (upload: string, label = PAYLOAD_LABEL): HTMLElement => {
  const url = new URL(
    "http://localhost:3000/admin/globals/global-why-us?veFocus=items.0.image&veKey=items.r1.image"
  );
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      ...originalLocation,
      href: url.toString(),
      origin: url.origin,
      pathname: url.pathname,
    },
  });
  const form = document.createElement("div");
  form.innerHTML = `
    <div id="items-row-0">
      <button type="button" class="collapsible__toggle">Item 01</button>
      <div class="field-type upload" id="field-items__0__image">
        ${label}
        <div class="upload__wrap"></div>
        <div class="upload__dropzoneAndUpload">${upload}</div>
      </div>
    </div>
  `;
  document.body.append(form);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <VisualEditingBridgeProvider>
        <OpenFormAnnouncer />
      </VisualEditingBridgeProvider>
    );
  });
  return form.querySelector<HTMLElement>("#field-items__0__image")!;
};

const loadValue = (field: HTMLElement, upload: string): void => {
  field.querySelector(".upload__dropzoneAndUpload")!.innerHTML = upload;
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.useRealTimers();
  document.body.innerHTML = "";
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
});

describe("a link to the admin with an upload field to focus", () => {
  it("focuses the first button of the file card of a filled upload and flashes the field", async () => {
    const field = renderAdminWithUploadField(FILLED_UPLOAD);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload-relationship-details__edit"));
    expect(field.hasAttribute("data-ve-reveal")).toBe(true);
  });

  it("focuses the first button of an empty upload and flashes the field", async () => {
    const field = renderAdminWithUploadField(EMPTY_UPLOAD);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload__createNewToggler"));
    expect(field.hasAttribute("data-ve-reveal")).toBe(true);
  });

  it("passes over a disabled button to the next one", async () => {
    const field = renderAdminWithUploadField(EMPTY_UPLOAD);
    field.querySelector(".upload__createNewToggler")?.setAttribute("disabled", "");
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload__listToggler"));
  });

  it("focuses the button of a filled upload, not a button another plugin renders beside its label", async () => {
    const field = renderAdminWithUploadField(FILLED_UPLOAD, LABEL_WITH_A_COMMENT_BUTTON);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload-relationship-details__edit"));
  });

  it("focuses the button of an empty upload, not a button another plugin renders beside its label", async () => {
    const field = renderAdminWithUploadField(EMPTY_UPLOAD, LABEL_WITH_A_COMMENT_BUTTON);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload__createNewToggler"));
  });

  it("focuses a button beside the label once the value of the field rendered no control for a while", async () => {
    const field = renderAdminWithUploadField(LOADING_UPLOAD, LABEL_WITH_A_COMMENT_BUTTON);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(document.body);

    await act(() => vi.advanceTimersByTimeAsync(VALUE_NEVER_LOADS_MS));

    expect(document.activeElement).toBe(field.querySelector(".comment-button"));
  });
});

describe("a link to the admin with an upload field whose value loads after the field", () => {
  it("focuses the first button of the file card of a filled upload once it mounts", async () => {
    const field = renderAdminWithUploadField(LOADING_UPLOAD, LABEL_WITH_A_COMMENT_BUTTON);
    await act(() => vi.advanceTimersByTimeAsync(VALUE_LOADS_MS));
    loadValue(field, FILLED_UPLOAD);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload-relationship-details__edit"));
  });

  it("focuses the first button of an empty upload once it mounts", async () => {
    const field = renderAdminWithUploadField(LOADING_UPLOAD, LABEL_WITH_A_COMMENT_BUTTON);
    await act(() => vi.advanceTimersByTimeAsync(VALUE_LOADS_MS));
    loadValue(field, EMPTY_UPLOAD);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));

    expect(document.activeElement).toBe(field.querySelector(".upload__createNewToggler"));
  });

  it("leaves the focus where the user put it while the value loads", async () => {
    const field = renderAdminWithUploadField(LOADING_UPLOAD, LABEL_WITH_A_COMMENT_BUTTON);
    const search = document.createElement("input");
    document.body.append(search);
    await act(() => vi.advanceTimersByTimeAsync(WALK_MS));
    search.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    search.focus();
    loadValue(field, FILLED_UPLOAD);
    await act(() => vi.advanceTimersByTimeAsync(VALUE_NEVER_LOADS_MS));

    expect(document.activeElement).toBe(search);
  });
});
