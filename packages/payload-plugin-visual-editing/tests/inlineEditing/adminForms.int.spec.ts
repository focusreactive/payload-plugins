import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminForms } from "../../src/client/inlineEditing/adminForms";
import type { VeRowOptions, VeRowsField } from "../../src/shared/protocol";

import {
  ASKS_LEFT_UNANSWERED,
  createAdminForms,
  OPENER_ASKED_EVERY_MS,
} from "../../src/client/inlineEditing/adminForms";
import { createEditRoutes } from "../../src/client/inlineEditing/editRoutes";
import {
  VE_ADMIN_UNLOADED_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../src/shared/protocol";
import { endpointsInMemory } from "../support/endpoints";
import { createWindowPair } from "../support/windowPair";

const ADMIN_ORIGIN = "http://admin.test";
const PAGE_ORIGIN = "http://site.test";

const PAGE = { collectionSlug: "pages", docId: "1", kind: "collection" } as const;
const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
const FOOTER = { collectionSlug: "footer", kind: "global" } as const;

const ROWS_OPTIONS: VeRowOptions = {
  addsRows: true,
  blocks: [],
  canUpdate: true,
  hidableRowIds: [],
  hiddenRowIds: [],
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: [],
};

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
    const posted = (data: unknown, { origin = ADMIN_ORIGIN, source = opener as unknown } = {}) => {
      for (const listener of listeners) {
        listener({ data, origin, source } as unknown as MessageEvent);
      }
    };
    const fromTheAdmin = (data: unknown) => posted(data);
    const answer = () =>
      fromTheAdmin({
        open: [PAGE],
        supports: ["rows"],
        takesEdits: PAGE,
        type: VE_OPEN_FORMS_TYPE,
      });
    const unload = () => fromTheAdmin({ type: VE_ADMIN_UNLOADED_TYPE });
    return { answer, popup: popup as unknown as Window, posted, unload };
  };

  let forms: AdminForms;
  let popup: Window;
  let opener: { closed: boolean; postMessage: ReturnType<typeof vi.fn> };
  let answer: () => void;
  let unload: () => void;
  let posted: ReturnType<typeof popupOf>["posted"];
  let told: ReturnType<typeof vi.fn>;

  const SILENCE_MS = OPENER_ASKED_EVERY_MS * (ASKS_LEFT_UNANSWERED + 2);

  beforeEach(() => {
    vi.useFakeTimers();
    opener = { closed: false, postMessage: vi.fn() };
    const started = popupOf(opener);
    ({ answer, popup, posted, unload } = started);
    forms = createAdminForms(started.popup, () => ADMIN_ORIGIN);
    told = vi.fn();
    forms.onTold(told);
  });

  afterEach(() => {
    forms.dispose();
    vi.useRealTimers();
  });

  it("keeps asking the admin for its forms, and tells its listeners only of forms that changed", () => {
    answer();

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS);
    answer();
    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS);
    answer();

    expect(opener.postMessage).toHaveBeenCalledTimes(3);
    expect(told).toHaveBeenCalledTimes(1);
    expect(forms.isKnown()).toBe(true);
  });

  it("forgets the forms of an admin that stopped answering, so the page saves through its own endpoint", () => {
    answer();

    vi.advanceTimersByTime(SILENCE_MS);

    expect(forms.isKnown()).toBe(false);
    expect(forms.hasGoneSilent()).toBe(true);
    expect(forms.routeOf(PAGE)).toBe("unknown");
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("knows the forms again when the admin answers after it went silent", () => {
    answer();
    vi.advanceTimersByTime(SILENCE_MS);

    answer();

    expect(forms.isKnown()).toBe(true);
    expect(forms.hasGoneSilent()).toBe(false);
    expect(told).toHaveBeenCalledTimes(3);
  });

  it("forgets the forms at once when the admin unloads, so the page saves through its own endpoint without waiting for the silence", () => {
    answer();

    unload();

    expect(forms.isKnown()).toBe(false);
    expect(forms.hasGoneSilent()).toBe(true);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("forgets the forms when the admin unloads although the browser no longer names the unloaded admin as the sender", () => {
    answer();

    posted({ type: VE_ADMIN_UNLOADED_TYPE }, { source: null });

    expect(forms.isKnown()).toBe(false);
    expect(forms.hasGoneSilent()).toBe(true);
  });

  it("takes from no sender only the news that the admin unloads, and only from the origin of the admin", () => {
    answer();

    posted({ type: VE_ADMIN_UNLOADED_TYPE }, { origin: PAGE_ORIGIN, source: null });
    posted({ open: [], takesEdits: null, type: VE_OPEN_FORMS_TYPE }, { source: null });

    expect(forms.isKnown()).toBe(true);
    expect(forms.routeOf(PAGE)).toBe("form");
  });

  it("knows the forms again when the admin that unloaded answers once more", () => {
    answer();
    unload();

    answer();

    expect(forms.isKnown()).toBe(true);
    expect(forms.hasGoneSilent()).toBe(false);
  });

  it("does a row operation sent right after the admin unloaded through the endpoint of the page", async () => {
    answer();
    const endpoints = endpointsInMemory();
    endpoints.replyOnce(() =>
      Promise.resolve({ answer: { options: { ...ROWS_OPTIONS, rowIds: ["a", "b"] } }, ok: true })
    );
    endpoints.replyAlways(() =>
      Promise.resolve({ answer: { ok: true, rowIds: ["b", "a"] }, ok: true })
    );
    const routes = createEditRoutes({
      adminForms: forms,
      endpoints,
      holdsAnyForm: () => true,
      win: popup,
    });
    const blocks: VeRowsField = { ...PAGE, locale: "en", path: "blocks" };
    expect(routes.rowExecutorOf(PAGE, true)?.operate).toBe(
      endpoints.adminAt(opener as unknown as Window).rows.operate
    );

    unload();
    const answered = await routes
      .rowExecutorOf(PAGE, true)
      ?.operate(blocks, { by: 1, rowId: "a", type: "move" });

    expect(answered).toMatchObject({ ok: true });
    expect(endpoints.posted.map(({ path, through }) => [path, through])).toEqual([
      [VE_ROW_OPTIONS_PATH, "page"],
      [VE_ROW_OPERATION_PATH, "page"],
    ]);
    expect(endpoints.told).toEqual([]);
  });

  it("forgets nothing of an admin whose window was closed", () => {
    answer();
    opener.closed = true;

    vi.advanceTimersByTime(SILENCE_MS);

    expect(forms.isKnown()).toBe(true);
  });

  it("asks no more once it is disposed", () => {
    forms.dispose();
    const asked = opener.postMessage.mock.calls.length;

    vi.advanceTimersByTime(OPENER_ASKED_EVERY_MS * 3);

    expect(opener.postMessage).toHaveBeenCalledTimes(asked);
  });
});
