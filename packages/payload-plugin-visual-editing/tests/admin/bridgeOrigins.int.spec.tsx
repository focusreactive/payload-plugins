import { act, useContext, useEffect } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OpenFormsContext } from "../../src/admin/openField/openForms";
import { PreviewPagesContext } from "../../src/admin/previewPages";
import type { PreviewPage } from "../../src/admin/previewPages";
import { VisualEditingBridgeProvider } from "../../src/admin/VisualEditingBridgeProvider";
import { hearFrameSettings } from "../../src/client/frameSettings.js";
import {
  DATA_VISUAL_EDITING_ADMIN_ATTR,
  VE_ADMIN_UNLOADED_TYPE,
  VE_OPEN_FORMS_TYPE,
  LIVE_PREVIEW_FRAME_ID,
  VE_FRAME_HELLO_TYPE,
  VE_FRAME_SETTINGS_TYPE,
  VE_MESSAGE_TYPE,
} from "../../src/shared/protocol";
import type { VeOpenFieldMessage } from "../../src/shared/protocol";
import { createWindowPair } from "../support/windowPair.js";

const { translation } = vi.hoisted(() => ({
  translation: { language: "en", translations: {} as Record<string, unknown> },
}));

vi.mock("@payloadcms/ui", () => ({
  useTranslation: () => ({ i18n: translation }),
  useConfig: () => ({
    config: { routes: { api: "/api" }, serverURL: "" },
    getEntityConfig: () => null,
  }),
}));

const SITE_ORIGIN = "https://site.example";
const OTHER_ORIGIN = "https://elsewhere.example";

const openFieldOfAnotherDocument: VeOpenFieldMessage = {
  type: VE_MESSAGE_TYPE,
  path: "title",
  docId: "7",
  collectionSlug: "pages",
  kind: "collection",
};

const originalOpen = window.open;
const openSpy = vi.fn<(url?: string | URL, target?: string) => Window | null>();
let root: Root | null = null;

function AnnouncedPreviewPage({ page }: { page: PreviewPage }) {
  const announce = useContext(PreviewPagesContext);
  useEffect(() => announce(page), [announce, page]);
  return null;
}

const OPEN_PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

function AnnouncedOpenForm() {
  const openForms = useContext(OpenFormsContext);
  useEffect(
    () => openForms.announce({ document: OPEN_PAGE, readFormState: () => ({}) }),
    [openForms]
  );
  return null;
}

function mountBridgeWith(page: PreviewPage | null): void {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <VisualEditingBridgeProvider>
        {page ? <AnnouncedPreviewPage page={page} /> : null}
      </VisualEditingBridgeProvider>
    );
  });
}

function post(origin: string, source: Window | null): void {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", { data: openFieldOfAnotherDocument, origin, source })
    );
  });
}

const previewWindow = (): Window => ({ postMessage: vi.fn() }) as unknown as Window;

beforeEach(() => {
  translation.language = "en";
  translation.translations = {};
  openSpy.mockReset();
  openSpy.mockReturnValue({} as Window);
  window.open = openSpy as unknown as typeof window.open;
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  window.open = originalOpen;
  document.body.innerHTML = "";
});

describe("VisualEditingBridgeProvider — preview pages on another origin", () => {
  it("opens the field of a click from the live preview window on its own origin", () => {
    const frame = previewWindow();
    mountBridgeWith({ getWindow: () => frame, origin: SITE_ORIGIN });

    post(SITE_ORIGIN, frame);

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy.mock.calls[0]![0]).toContain("/admin/collections/pages/7");
  });

  it("ignores the live preview window once it shows a page of another origin", () => {
    const frame = previewWindow();
    mountBridgeWith({ getWindow: () => frame, origin: SITE_ORIGIN });

    post(OTHER_ORIGIN, frame);

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("ignores a window of the preview origin that is not the live preview", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });

    post(SITE_ORIGIN, previewWindow());

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("ignores another origin while no live preview is open", () => {
    mountBridgeWith(null);

    post(SITE_ORIGIN, previewWindow());

    expect(openSpy).not.toHaveBeenCalled();
  });

  it("stops accepting the preview origin after the live preview closes", () => {
    const frame = previewWindow();
    mountBridgeWith({ getWindow: () => frame, origin: SITE_ORIGIN });
    act(() => root!.render(<VisualEditingBridgeProvider>{null}</VisualEditingBridgeProvider>));

    post(SITE_ORIGIN, frame);

    expect(openSpy).not.toHaveBeenCalled();
  });
});

describe("VisualEditingBridgeProvider — a preview page the admin leaves", () => {
  const mountDocumentViewWith = (page: PreviewPage) => {
    const container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        <VisualEditingBridgeProvider rowOperations>
          <AnnouncedPreviewPage page={page} />
          <AnnouncedOpenForm />
        </VisualEditingBridgeProvider>
      );
    });
  };

  const leaveTheDocumentView = () =>
    act(() =>
      root!.render(<VisualEditingBridgeProvider rowOperations>{null}</VisualEditingBridgeProvider>)
    );

  it("is told at once, once the form of the document view is gone, that no form is open", () => {
    const shown = previewWindow();
    mountDocumentViewWith({ getWindow: () => shown, origin: SITE_ORIGIN });

    leaveTheDocumentView();

    expect(shown.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ open: [], takesEdits: null, type: VE_OPEN_FORMS_TYPE }),
      SITE_ORIGIN
    );
  });

  it("is told the admin unloads when the admin window navigates away or reloads, so it saves through its own endpoints at once", () => {
    const shown = previewWindow();
    mountDocumentViewWith({ getWindow: () => shown, origin: SITE_ORIGIN });

    window.dispatchEvent(new Event("pagehide"));

    expect(shown.postMessage).toHaveBeenLastCalledWith(
      { type: VE_ADMIN_UNLOADED_TYPE },
      SITE_ORIGIN
    );
  });

  it("left by an earlier document view is told the admin unloads too", () => {
    const shown = previewWindow();
    mountDocumentViewWith({ getWindow: () => shown, origin: SITE_ORIGIN });
    leaveTheDocumentView();

    window.dispatchEvent(new Event("pagehide"));

    expect(shown.postMessage).toHaveBeenLastCalledWith(
      { type: VE_ADMIN_UNLOADED_TYPE },
      SITE_ORIGIN
    );
  });
});

describe("VisualEditingBridgeProvider — frames asking whether to edit visually", () => {
  const frameInTheAdmin = ({ id, visualEditing }: { id?: string; visualEditing?: string } = {}) => {
    const frame = document.createElement("iframe");
    if (id) frame.id = id;
    if (visualEditing) frame.setAttribute("data-visual-editing", visualEditing);
    document.body.append(frame);
    const postToFrame = vi.spyOn(frame.contentWindow!, "postMessage");
    return { frame, postToFrame };
  };

  const helloFrom = (source: Window | null, origin: string) =>
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: VE_FRAME_HELLO_TYPE },
          origin,
          source,
        })
      );
    });

  const settings = (visualEditing: string) => ({ type: VE_FRAME_SETTINGS_TYPE, visualEditing });

  it("keeps visual editing on in the Live Preview frame", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });
    const { frame, postToFrame } = frameInTheAdmin({ id: LIVE_PREVIEW_FRAME_ID });

    helloFrom(frame.contentWindow, SITE_ORIGIN);

    expect(postToFrame).toHaveBeenCalledWith(settings("on"), SITE_ORIGIN);
  });

  it("sends the plugin catalog to the asking live preview and updates it on language changes", () => {
    translation.language = "fr";
    translation.translations = {
      general: { save: "Enregistrer" },
      visualEditing: { "toggle.always": "Toujours" },
    };
    const { frame, postToFrame } = frameInTheAdmin({ id: LIVE_PREVIEW_FRAME_ID });
    mountBridgeWith(null);

    expect(postToFrame).toHaveBeenLastCalledWith(settings("on"), "*");
    helloFrom(frame.contentWindow, SITE_ORIGIN);
    expect(postToFrame).toHaveBeenLastCalledWith(
      { ...settings("on"), i18n: { language: "fr", messages: { "toggle.always": "Toujours" } } },
      SITE_ORIGIN
    );

    translation.language = "en";
    translation.translations = { visualEditing: { "toggle.always": "Always" } };
    act(() => root!.render(<VisualEditingBridgeProvider>{null}</VisualEditingBridgeProvider>));
    expect(postToFrame).toHaveBeenLastCalledWith(
      { ...settings("on"), i18n: { language: "en", messages: { "toggle.always": "Always" } } },
      SITE_ORIGIN
    );
  });

  it("answers a registered preview pop-up's hello with the admin language", async () => {
    const messages = { "toggle.always": "Toujours" };
    translation.language = "fr";
    translation.translations = { visualEditing: messages };
    const adminOrigin = window.location.origin;
    const { page } = createWindowPair({ adminOrigin, isPopup: true, pageOrigin: SITE_ORIGIN });
    let popup: Window | null = null;
    mountBridgeWith({ getWindow: () => popup, origin: SITE_ORIGIN });
    popup = page;

    const receive = vi.fn();
    const stop = hearFrameSettings(page, () => adminOrigin, receive);
    try {
      await vi.waitFor(() =>
        expect(receive).toHaveBeenCalledExactlyOnceWith({
          i18n: { language: "fr", messages },
          visualEditing: "on",
        })
      );
    } finally {
      stop();
    }
  });

  it("ignores hellos from an unregistered pop-up or a registered pop-up at another origin", () => {
    translation.language = "fr";
    translation.translations = { visualEditing: { "toggle.always": "Toujours" } };
    const registered = previewWindow();
    const unregistered = previewWindow();
    mountBridgeWith({ getWindow: () => registered, origin: SITE_ORIGIN });
    vi.mocked(registered.postMessage).mockClear();

    helloFrom(unregistered, SITE_ORIGIN);
    helloFrom(registered, OTHER_ORIGIN);

    expect(registered.postMessage).not.toHaveBeenCalled();
    expect(unregistered.postMessage).not.toHaveBeenCalled();
  });

  it("turns visual editing off in any other frame of the admin, such as a card in a field", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });
    const { frame, postToFrame } = frameInTheAdmin();

    helloFrom(frame.contentWindow, SITE_ORIGIN);

    expect(postToFrame).toHaveBeenCalledWith(settings("off"), SITE_ORIGIN);
  });

  it("answers a frame of an origin it has no Live Preview for", () => {
    mountBridgeWith(null);
    const { frame, postToFrame } = frameInTheAdmin();

    helloFrom(frame.contentWindow, OTHER_ORIGIN);

    expect(postToFrame).toHaveBeenCalledWith(settings("off"), OTHER_ORIGIN);
  });

  it("follows the attribute of the frame over its place", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });
    const card = frameInTheAdmin({ visualEditing: "on" });
    const preview = frameInTheAdmin({ id: LIVE_PREVIEW_FRAME_ID, visualEditing: "off" });

    helloFrom(card.frame.contentWindow, SITE_ORIGIN);
    helloFrom(preview.frame.contentWindow, SITE_ORIGIN);

    expect(card.postToFrame).toHaveBeenCalledWith(settings("on"), SITE_ORIGIN);
    expect(preview.postToFrame).toHaveBeenCalledWith(settings("off"), SITE_ORIGIN);
  });

  it("answers no frame of an opaque origin, such as a sandboxed iframe", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });
    const { frame, postToFrame } = frameInTheAdmin();

    helloFrom(frame.contentWindow, "null");

    expect(postToFrame).not.toHaveBeenCalled();
  });

  it("tells the frames already in the admin when it mounts, whatever their origin", () => {
    const card = frameInTheAdmin();
    const preview = frameInTheAdmin({ id: LIVE_PREVIEW_FRAME_ID });

    mountBridgeWith(null);

    expect(card.postToFrame).toHaveBeenCalledWith(settings("off"), "*");
    expect(preview.postToFrame).toHaveBeenCalledWith(settings("on"), "*");
  });

  it("marks its document as the admin while it is mounted", () => {
    mountBridgeWith(null);
    expect(document.documentElement.hasAttribute(DATA_VISUAL_EDITING_ADMIN_ATTR)).toBe(true);

    act(() => root?.unmount());
    expect(document.documentElement.hasAttribute(DATA_VISUAL_EDITING_ADMIN_ATTR)).toBe(false);
  });

  it("answers only the frame that asked", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });
    const asking = frameInTheAdmin();
    const other = frameInTheAdmin();

    helloFrom(asking.frame.contentWindow, SITE_ORIGIN);

    expect(asking.postToFrame).toHaveBeenCalledOnce();
    expect(other.postToFrame).not.toHaveBeenCalled();
  });

  it("answers no window that is not a frame of the admin", () => {
    mountBridgeWith({ getWindow: previewWindow, origin: SITE_ORIGIN });
    const { postToFrame } = frameInTheAdmin();

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: VE_FRAME_HELLO_TYPE },
          origin: SITE_ORIGIN,
          source: previewWindow(),
        })
      );
    });

    expect(postToFrame).not.toHaveBeenCalled();
  });
});
