import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminForms } from "../../src/client/inlineEditing/adminForms";

import {
  ASKS_LEFT_UNANSWERED,
  createAdminForms,
  OPENER_ASKED_EVERY_MS,
} from "../../src/client/inlineEditing/adminForms";
import { VE_OPEN_FORMS_TYPE } from "../../src/shared/protocol";
import { createWindowPair } from "../support/windowPair";

const ADMIN_ORIGIN = "http://admin.test";
const PAGE_ORIGIN = "http://site.test";

const PAGE = { collectionSlug: "pages", docId: "1", kind: "collection" } as const;
const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
const FOOTER = { collectionSlug: "footer", kind: "global" } as const;

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe("the forms the admin told the page of", () => {
  let forms: AdminForms | null = null;
  const pair = createWindowPair({ adminOrigin: ADMIN_ORIGIN, pageOrigin: PAGE_ORIGIN });

  const start = () => {
    forms = createAdminForms(pair.page, () => ADMIN_ORIGIN);
    return forms;
  };

  const tell = async (message: unknown, origin = PAGE_ORIGIN) => {
    pair.page.postMessage(message, origin);
    await settled();
  };

  afterEach(() => {
    forms?.dispose();
    forms = null;
    vi.restoreAllMocks();
  });

  it("knows no route of any document before the admin told", () => {
    const started = start();

    expect(started.isKnown()).toBe(false);
    expect(started.routeOf(PAGE)).toBe("unknown");
    expect(started.takesEdits()).toBeNull();
  });

  it("routes the document whose form takes edits to the form, one open in a drawer to the admin and any other to the endpoint", async () => {
    const started = start();

    await tell({
      open: [PAGE, HEADER],
      takesEdits: { ...PAGE, locale: "en" },
      type: VE_OPEN_FORMS_TYPE,
    });

    expect(started.isKnown()).toBe(true);
    expect(started.takesEdits()).toEqual({ ...PAGE, locale: "en" });
    expect(started.routeOf(PAGE)).toBe("form");
    expect(started.routeOf(HEADER)).toBe("admin");
    expect(started.routeOf(FOOTER)).toBe("endpoint");
  });

  it("knows what the admin says it supports, and nothing of an admin that does not say", async () => {
    const started = start();
    expect(started.supports("rows")).toBe(false);

    await tell({ open: [], takesEdits: null, type: VE_OPEN_FORMS_TYPE });
    expect(started.supports("rows")).toBe(false);

    await tell({
      open: [],
      supports: ["rows", "later"],
      takesEdits: null,
      type: VE_OPEN_FORMS_TYPE,
    });
    expect(started.supports("rows")).toBe(true);

    await tell({ open: [], supports: "rows", takesEdits: null, type: VE_OPEN_FORMS_TYPE });
    expect(started.supports("rows")).toBe(false);
  });

  it("follows the latest forms the admin told of", async () => {
    const started = start();
    await tell({ open: [PAGE, HEADER], takesEdits: PAGE, type: VE_OPEN_FORMS_TYPE });

    await tell({ open: [PAGE], takesEdits: PAGE, type: VE_OPEN_FORMS_TYPE });

    expect(started.routeOf(HEADER)).toBe("endpoint");
  });

  it("routes every document to the endpoint when no form takes edits", async () => {
    const started = start();

    await tell({ open: [], takesEdits: null, type: VE_OPEN_FORMS_TYPE });

    expect(started.routeOf(PAGE)).toBe("endpoint");
  });

  it("ignores a message that is not one of the open forms", async () => {
    const started = start();

    await tell({ open: "everything", takesEdits: PAGE, type: VE_OPEN_FORMS_TYPE });

    expect(started.isKnown()).toBe(false);
  });

  it("tells its listeners each time the admin told of its forms", async () => {
    const started = start();
    const listener = vi.fn();
    started.onTold(listener);

    await tell({ open: [PAGE], takesEdits: PAGE, type: VE_OPEN_FORMS_TYPE });
    await tell({ open: [], takesEdits: PAGE, type: VE_OPEN_FORMS_TYPE });
    await tell({ open: "everything", type: VE_OPEN_FORMS_TYPE });

    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("a preview in a window of its own, whose admin may be reloaded under it", () => {
  type Heard = (event: MessageEvent) => void;

  const popupOf = (opener: { closed: boolean; postMessage: ReturnType<typeof vi.fn> }) => {
    const listeners = new Set<Heard>();
    const popup = {
      addEventListener: (_type: string, listener: Heard) => listeners.add(listener),
      location: { origin: PAGE_ORIGIN },
      opener,
      removeEventListener: (_type: string, listener: Heard) => listeners.delete(listener),
    };
    Object.assign(popup, { parent: popup });
    const answer = () => {
      const data = { open: [PAGE], supports: ["rows"], takesEdits: PAGE, type: VE_OPEN_FORMS_TYPE };
      for (const listener of listeners) {
        listener({ data, origin: ADMIN_ORIGIN, source: opener } as unknown as MessageEvent);
      }
    };
    return { answer, popup: popup as unknown as Window };
  };

  let forms: AdminForms;
  let opener: { closed: boolean; postMessage: ReturnType<typeof vi.fn> };
  let answer: () => void;
  let lost: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    opener = { closed: false, postMessage: vi.fn() };
    const started = popupOf(opener);
    ({ answer } = started);
    forms = createAdminForms(started.popup, () => ADMIN_ORIGIN);
    lost = vi.fn();
    forms.onLost(lost);
  });

  afterEach(() => {
    forms.dispose();
    vi.useRealTimers();
  });

  it("keeps asking the admin for its forms, and tells its listeners only of forms that changed", () => {
    const told = vi.fn();
    forms.onTold(told);
    answer();

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS);
    answer();
    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS);
    answer();

    expect(opener.postMessage).toHaveBeenCalledTimes(3);
    expect(told).toHaveBeenCalledTimes(1);
    expect(lost).not.toHaveBeenCalled();
  });

  it("says once that the admin is lost when it stops answering, as after a reload that shows the preview in a frame again", () => {
    answer();

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * (ASKS_LEFT_UNANSWERED + 2));

    expect(lost).toHaveBeenCalledTimes(1);
  });

  it("says that the admin is found again when it answers after it was lost, and not at any other answer", () => {
    const found = vi.fn();
    forms.onFoundAgain(found);
    answer();
    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS);
    answer();
    expect(found).not.toHaveBeenCalled();

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * (ASKS_LEFT_UNANSWERED + 2));
    answer();

    expect(lost).toHaveBeenCalledTimes(1);
    expect(found).toHaveBeenCalledTimes(1);
  });

  it("says nothing of an admin that never told of its forms, nor of one whose window was closed", () => {
    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * 5);
    expect(lost).not.toHaveBeenCalled();

    answer();
    opener.closed = true;
    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * 5);

    expect(lost).not.toHaveBeenCalled();
  });

  it("can lose the admin again after it answered once more", () => {
    answer();
    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * (ASKS_LEFT_UNANSWERED + 2));
    answer();

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * (ASKS_LEFT_UNANSWERED + 2));

    expect(lost).toHaveBeenCalledTimes(2);
  });

  it("asks no more once it is disposed", () => {
    forms.dispose();
    const asked = opener.postMessage.mock.calls.length;

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * 3);

    expect(opener.postMessage).toHaveBeenCalledTimes(asked);
  });
});
