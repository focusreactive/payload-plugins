import { afterEach, describe, expect, it, vi } from "vitest";

import type { AdminForms } from "../../src/client/inlineEditing/adminForms";

import { createAdminForms } from "../../src/client/inlineEditing/adminForms";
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
