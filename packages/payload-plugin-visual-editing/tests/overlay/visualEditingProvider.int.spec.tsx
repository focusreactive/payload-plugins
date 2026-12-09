import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  useVisualEditing,
  VisualEditingProvider,
} from "../../src/client/react/VisualEditingProvider";
import { VE_DOCUMENT_SAVED_TYPE, VE_FRAME_SETTINGS_TYPE } from "../../src/shared/protocol";
import {
  ADMIN_ORIGIN,
  frameTurnedOff,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
  stubFrameElement,
} from "../support/previewWindow";

let container: HTMLDivElement;
let root: Root;
const originalTop = window.top;

let chooseMode: ReturnType<typeof useVisualEditing>["setMode"] = () => undefined;

function Probe() {
  const { available, mode, setMode } = useVisualEditing();
  chooseMode = setMode;
  return (
    <>
      <span data-testid="available">{String(available)}</span>
      <span data-testid="mode">{mode}</span>
    </>
  );
}

function renderProvider(props: {
  available?: boolean;
  framedOnly?: boolean;
  adminOrigin?: string;
  accentColor?: string;
  accentTextColor?: string;
  onSave?: () => void;
}) {
  act(() => {
    root.render(
      <VisualEditingProvider {...props}>
        <Probe />
      </VisualEditingProvider>
    );
  });
}

function setFramed(framed: boolean) {
  Object.defineProperty(window, "top", {
    configurable: true,
    value: framed ? ({} as Window) : window,
  });
}

const availableText = () => container.querySelector('[data-testid="available"]')?.textContent;
const modeText = () => container.querySelector('[data-testid="mode"]')?.textContent;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  Object.defineProperty(window, "top", { configurable: true, value: originalTop });
  localStorage.clear();
  restorePreviewWindow();
});

describe("VisualEditingProvider — framedOnly", () => {
  it("hides the overlay in a standalone tab", () => {
    setFramed(false);
    renderProvider({ available: true, framedOnly: true });
    expect(availableText()).toBe("false");
  });

  it("shows the overlay inside the CMS preview iframe", () => {
    setFramed(true);
    renderProvider({ available: true, framedOnly: true });
    expect(availableText()).toBe("true");
  });

  it("default (framedOnly off) stays available in a standalone tab", () => {
    setFramed(false);
    renderProvider({ available: true });
    expect(availableText()).toBe("true");
  });

  it("never available when the consumer prop is false", () => {
    setFramed(true);
    renderProvider({ available: false, framedOnly: true });
    expect(availableText()).toBe("false");
  });
});

describe("VisualEditingProvider — a frame that turns visual editing off", () => {
  it("is never available in a frame of its own origin with the attribute", () => {
    setFramed(true);
    stubFrameElement(frameTurnedOff());

    renderProvider({ available: true, framedOnly: true });

    expect(availableText()).toBe("false");
  });

  it("turns off when the admin answers that its frame turns it off", () => {
    setFramed(true);
    stubAdminWindow({ postMessage: vi.fn() });
    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: true, framedOnly: true });
    expect(availableText()).toBe("true");

    act(() => postFromAdmin({ type: VE_FRAME_SETTINGS_TYPE, visualEditing: "off" }));

    expect(availableText()).toBe("false");
  });

  it("stays off as the admin answered when drafts turn off and on again", () => {
    setFramed(true);
    stubAdminWindow({ postMessage: vi.fn() });
    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: true, framedOnly: true });
    act(() => postFromAdmin({ type: VE_FRAME_SETTINGS_TYPE, visualEditing: "off" }));

    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: false, framedOnly: true });
    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: true, framedOnly: true });

    expect(availableText()).toBe("false");
  });

  it("stays available when the admin answers on", () => {
    setFramed(true);
    stubAdminWindow({ postMessage: vi.fn() });
    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: true, framedOnly: true });

    act(() => postFromAdmin({ type: VE_FRAME_SETTINGS_TYPE, visualEditing: "on" }));

    expect(availableText()).toBe("true");
  });
});

describe("VisualEditingProvider — drafts turning on", () => {
  it("keeps the mode the editor chose on a page whose storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    renderProvider({ available: false });
    act(() => chooseMode("hover"));

    renderProvider({ available: true });
    vi.restoreAllMocks();

    expect(modeText()).toBe("hover");
  });
});

const accentOf = () => document.documentElement.style.getPropertyValue("--ve-accent");
const accentTextOf = () => document.documentElement.style.getPropertyValue("--ve-accent-text");

describe("VisualEditingProvider — accent", () => {
  it("sets the accent the overlay draws with, and takes it away on unmount", () => {
    renderProvider({ available: true, accentColor: "#ea580c", accentTextColor: "#111111" });

    expect(accentOf()).toBe("#ea580c");
    expect(accentTextOf()).toBe("#111111");

    act(() => root.unmount());
    root = createRoot(container);

    expect(accentOf()).toBe("");
    expect(accentTextOf()).toBe("");
  });

  it("leaves the default to the overlay when no accent is passed", () => {
    renderProvider({ available: true });

    expect(accentOf()).toBe("");
  });
});

describe("VisualEditingProvider — onSave", () => {
  const SAVED = {
    collectionSlug: "pages",
    docId: "7",
    kind: "collection",
    type: VE_DOCUMENT_SAVED_TYPE,
  };

  it("is called when the admin reports a save, and only then", () => {
    setFramed(true);
    stubAdminWindow({ postMessage: vi.fn() });
    const onSave = vi.fn();
    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: true, onSave });

    postFromAdmin(SAVED, { origin: "https://elsewhere.example" });
    postFromAdmin({ type: "payload-document-event" });
    expect(onSave).not.toHaveBeenCalled();

    postFromAdmin(SAVED);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("is not called on a page where visual editing is not available", () => {
    setFramed(true);
    stubAdminWindow({ postMessage: vi.fn() });
    const onSave = vi.fn();
    renderProvider({ adminOrigin: ADMIN_ORIGIN, available: false, onSave });

    postFromAdmin(SAVED);

    expect(onSave).not.toHaveBeenCalled();
  });
});
