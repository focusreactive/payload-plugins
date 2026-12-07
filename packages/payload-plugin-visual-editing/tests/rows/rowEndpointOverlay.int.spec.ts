import type { MockInstance } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";
import type { VeBlockTemplateOption, VeRowOptions } from "../../src/shared/protocol";

import { createOverlay } from "../../src/client/createOverlay";
import {
  BLOCK_TEMPLATES_KEPT_MS,
  ROW_OPTIONS_KEPT_MS,
} from "../../src/client/rows/endpointRowExecutor";
import { DATA_VE_SAVE_STATUS_ATTR } from "../../src/client/inlineEditing/saveStatus";
import { DATA_VE_BLOCK_PICKER_ATTR } from "../../src/client/rows/blockPicker";
import { DATA_VE_GHOST_ATTR } from "../../src/client/rows/foreseenRows";
import { ROW_SHOWN_OR_TOLD_MS, ROW_SHOWN_WAITS } from "../../src/client/rows/rowEditing";
import {
  DATA_VE_ROW_ACTION_ATTR,
  DATA_VE_ROW_OWNER_ATTR,
  ROW_ACTIONS,
  ROWS_LAYER,
} from "../../src/client/rows/rowToolbar";
import { applyVisualEditingRow } from "../../src/client/visualEditingRow";
import {
  VE_BLOCK_TEMPLATES_PATH,
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_MESSAGE_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPERATION_TYPE,
  VE_ROW_OPTIONS_PATH,
  VE_ROW_OPTIONS_REQUEST_TYPE,
} from "../../src/shared/protocol";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { postFromAdmin, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const PAYLOAD_API = "https://cms.example.com/api";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const HEADER = { collectionSlug: "header", kind: "global" } as const;

const CATEGORY = { collectionSlug: "categories", docId: "3", kind: "collection" } as const;

const SECTIONS = { ...HEADER, locale: "en", path: "sections" };

const PROMO_BLOCK = { label: "Promo", slug: "promo" };

const LINKS_BLOCK = { label: "Links", slug: "links" };

const SALE_PROMO: VeBlockTemplateOption = { blockType: "promo", id: "t-1", label: "Sale promo" };

const OPTIONS: VeRowOptions = {
  addsRows: true,
  blocks: [PROMO_BLOCK, LINKS_BLOCK],
  canUpdate: true,
  hidableRowIds: ["promo", "links"],
  hiddenRowIds: [],
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: ["promo", "links"],
};

const DOCUMENTS = [
  { ...HEADER, inline: "inline", label: "Header" },
  { ...CATEGORY, inline: "admin", label: "Category", reason: "no-drafts" },
];

type Asked = { path: string; body: Record<string, unknown> };

type Reply = { answer: unknown; ok: boolean };

type Done = {
  rowsLeft?: string[];
  newRowId?: string;
  restoreToken?: string;
  cannotBeUndone?: boolean;
};

type Message = { type: string; path: string; body: Record<string, unknown>; requestId: string };

const element = (tag: string, ...children: (Node | string)[]): HTMLElement => {
  const created = document.createElement(tag);
  created.append(...children);
  return created;
};

const drawn = (created: HTMLElement, top: number): HTMLElement => {
  created.getBoundingClientRect = () => new DOMRect(0, top, 800, 200);
  return created;
};

const shadowOfTheLayer = () =>
  document.querySelector(`[data-ve-layer="${ROWS_LAYER}"]`)?.shadowRoot ?? null;

const toolbar = () => shadowOfTheLayer()?.querySelector<HTMLElement>('[role="toolbar"]') ?? null;

const isToolbarShown = () => {
  const shown = toolbar();
  return shown !== null && shown.style.display !== "none";
};

const button = (action: string) =>
  shadowOfTheLayer()?.querySelector<HTMLButtonElement>(
    `[${DATA_VE_ROW_ACTION_ATTR}="${action}"]`
  ) as HTMLButtonElement;

const ownerOnTheToolbar = () =>
  shadowOfTheLayer()?.querySelector<HTMLElement>(`[${DATA_VE_ROW_OWNER_ATTR}]`) as HTMLElement;

const pointAt = (target: Element) => {
  const { height, left, top, width } = target.getBoundingClientRect();
  target.dispatchEvent(
    new MouseEvent("pointermove", {
      bubbles: true,
      clientX: left + width / 2,
      clientY: top + height / 2,
    })
  );
};

const status = () => document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)?.shadowRoot;

const statusLabel = () => status()?.querySelector("span")?.textContent;

const statusLink = () => status()?.querySelector("a");

const statusButtons = () => [...(status()?.querySelectorAll("button") ?? [])];

const undo = () => statusButtons().find(({ textContent }) => textContent === "Undo");

const pickerShadow = () =>
  document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)?.shadowRoot as ShadowRoot;

const pickerCards = () => [...pickerShadow().querySelectorAll<HTMLButtonElement>(".grid button")];

const placeholders = () => [...document.querySelectorAll(`[${DATA_VE_GHOST_ATTR}]`)];

const pickerTabs = () => [...pickerShadow().querySelectorAll<HTMLButtonElement>('[role="tab"]')];

const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(0);
};

const MODES = [
  "in a tab of its own",
  "next to an admin whose form holds another document",
] as const;

describe.each(MODES)("row operations saved by the endpoint, %s", (mode) => {
  const isNextToAnAdmin = mode !== MODES[0];

  let main: HTMLElement;
  let promo: HTMLElement;
  let links: HTMLElement;
  let categoryName: HTMLElement;
  let overlay: Overlay;
  let ctx: OverlayCtx;
  let asked: Asked[];
  let rowIds: string[];
  let options: VeRowOptions;
  let templates: VeBlockTemplateOption[] | null;
  let operationReply: (body: Record<string, unknown>) => Reply;
  let postToAdmin: ReturnType<typeof vi.fn>;
  let fetchEndpoint: ReturnType<typeof vi.fn>;
  let onEdited: ReturnType<typeof vi.fn>;
  let open: MockInstance<typeof window.open>;

  const replyTo = (path: string, body: Record<string, unknown>): Reply => {
    asked.push({ body, path });
    if (path === VE_DOCUMENTS_PATH) return { answer: { documents: DOCUMENTS }, ok: true };
    if (path === VE_BLOCK_TEMPLATES_PATH) {
      return templates ? { answer: { templates }, ok: true } : { answer: null, ok: false };
    }
    if (path === VE_ROW_OPERATION_PATH) return operationReply(body);
    if (path !== VE_ROW_OPTIONS_PATH) return { answer: null, ok: false };
    const ofTheHeader = body.collectionSlug === HEADER.collectionSlug;
    return {
      answer: {
        options: ofTheHeader
          ? { ...options, rowIds }
          : { ...OPTIONS, canUpdate: false, hidableRowIds: [], rowIds: ["news"] },
      },
      ok: true,
    };
  };

  const answerThroughTheAdmin = (message: Message) => {
    if (message.type !== VE_ENDPOINT_REQUEST_TYPE) return;
    const { answer, ok } = replyTo(message.path, message.body);
    queueMicrotask(() =>
      postFromAdmin({ answer, ok, requestId: message.requestId, type: VE_ENDPOINT_ANSWER_TYPE })
    );
  };

  const answerTheFetch = (url: string, init: RequestInit) => {
    const { answer, ok } = replyTo(url.replace(PAYLOAD_API, ""), JSON.parse(String(init.body)));
    return Promise.resolve({ json: () => Promise.resolve(answer), ok } as Response);
  };

  const refreshesAsked = () =>
    isNextToAnAdmin ? toldToAdmin(VE_DOCUMENT_WRITTEN_TYPE).length : onEdited.mock.calls.length;

  const operations = () =>
    asked.filter(({ path }) => path === VE_ROW_OPERATION_PATH).map(({ body }) => body);

  const toldToAdmin = (type: string) =>
    postToAdmin.mock.calls
      .map(([message]) => message as Message)
      .filter((message) => message.type === type);

  const start = async () => {
    ctx = overlayCtx({
      document: { collection: PAGE.collectionSlug, id: PAGE.docId },
      inlineEditing: true,
      instantPreview: true,
      locale: "en",
      mode: "hover",
      onEdited,
      payloadApi: PAYLOAD_API,
    });
    overlay = createOverlay(main, () => ctx);
    await settle();
    if (isNextToAnAdmin) {
      postFromAdmin({
        open: [],
        supports: ["rows", "templates", "row-endpoints"],
        takesEdits: { ...PAGE, locale: "en" },
        type: VE_OPEN_FORMS_TYPE,
      });
    }
    await settle();
  };

  const pointAtARow = async (row: Element) => {
    pointAt(row);
    await settle();
    await settle();
  };

  const press = async (action: string) => {
    button(action).click();
    await settle();
  };

  const done = ({ rowsLeft = rowIds, ...answer }: Done = {}): Reply => {
    rowIds = rowsLeft;
    return {
      answer: { autosave: false, ok: true, options: { ...options, rowIds }, rowIds, ...answer },
      ok: true,
    };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("innerHeight", 800);
    document.body.innerHTML = "";
    main = element("main");
    document.body.append(main);
    promo = drawn(
      element(
        "section",
        element(
          "p",
          markedText("Sale", { ...HEADER, key: "sections.promo.text", path: "sections.0.text" })
        )
      ),
      0
    );
    links = drawn(
      element(
        "section",
        element(
          "p",
          markedText("Docs", { ...HEADER, key: "sections.links.title", path: "sections.1.title" })
        )
      ),
      200
    );
    categoryName = element(
      "span",
      markedText("News", { ...CATEGORY, key: "tags.news.name", path: "tags.0.name" })
    );
    main.append(
      element("h1", markedText("Hello", { ...PAGE, key: "title", path: "title" })),
      promo,
      links,
      drawn(element("section", categoryName), 400)
    );
    asked = [];
    rowIds = ["promo", "links"];
    options = OPTIONS;
    templates = [];
    operationReply = () => done();
    onEdited = vi.fn();
    postToAdmin = vi.fn(answerThroughTheAdmin);
    fetchEndpoint = vi.fn(answerTheFetch);
    vi.stubGlobal("fetch", fetchEndpoint);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
    if (isNextToAnAdmin) stubAdminWindow({ closed: false, postMessage: postToAdmin });
  });

  afterEach(() => {
    overlay.dispose();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    open.mockRestore();
    vi.useRealTimers();
  });

  it("asks the endpoint for the rows of the document, not a form, and reaches it the way this page reaches Payload", async () => {
    await start();

    await pointAtARow(links);

    expect(isToolbarShown()).toBe(true);
    expect(asked.filter(({ path }) => path === VE_ROW_OPTIONS_PATH)).toEqual([
      { body: expect.objectContaining(SECTIONS), path: VE_ROW_OPTIONS_PATH },
    ]);
    expect(toldToAdmin(VE_ROW_OPTIONS_REQUEST_TYPE)).toEqual([]);
    expect(fetchEndpoint.mock.calls.length > 0).toBe(!isNextToAnAdmin);
  });

  it("names the document of the row on its toolbar, as the frame of a text of that document does", async () => {
    await start();

    await pointAtARow(links);

    expect(ownerOnTheToolbar().hidden).toBe(false);
    expect(ownerOnTheToolbar().textContent).toBe("Header");
  });

  it("names no document on the toolbar when the page turned the names of documents off", async () => {
    await start();
    ctx.documentBadge = "none";

    await pointAtARow(links);

    expect(isToolbarShown()).toBe(true);
    expect(ownerOnTheToolbar().hidden).toBe(true);
  });

  it("moves a row, says which document was saved as a draft with a link that opens it, and takes the move back on Undo", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ rowsLeft: ["links", "promo"] });

    await press(ROW_ACTIONS.up);

    expect(operations()).toEqual([
      expect.objectContaining({
        ...SECTIONS,
        base: ["promo", "links"],
        operation: { by: -1, rowId: "links", type: "move" },
      }),
    ]);
    expect(toldToAdmin(VE_ROW_OPERATION_TYPE)).toEqual([]);
    expect(statusLabel()).toBe("Saved as a draft of Header");
    expect(statusLink()?.textContent).toBe("Open");

    undo()?.click();
    await settle();

    expect(operations().at(-1)).toMatchObject({
      base: ["links", "promo"],
      operation: { by: 1, rowId: "links", type: "move" },
    });
  });

  it("tells the admin that the document was written, or the page itself when no admin is told", async () => {
    await start();
    await pointAtARow(links);

    await press(ROW_ACTIONS.up);

    const written = toldToAdmin(VE_DOCUMENT_WRITTEN_TYPE);
    if (isNextToAnAdmin) {
      expect(written).toEqual([{ ...HEADER, locale: "en", type: VE_DOCUMENT_WRITTEN_TYPE }]);
      expect(onEdited).not.toHaveBeenCalled();
    } else {
      expect(written).toEqual([]);
      expect(onEdited).toHaveBeenCalledTimes(1);
    }
  });

  it("adds the block the editor picked", async () => {
    await start();
    await pointAtARow(links);

    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();

    expect(operations()).toEqual([
      expect.objectContaining({
        ...SECTIONS,
        operation: { beside: "links", blockType: "promo", side: "after", type: "add" },
      }),
    ]);
  });

  it("opens a plain new row in the admin to be filled in: in the admin next to the page, or in a new tab of the admin", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "fresh", rowsLeft: ["promo", "links", "fresh"] });
    open.mockImplementation(() => window);

    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();
    await settle();

    expect(ctx.buildAdminEditUrl).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...HEADER, key: "sections.fresh", path: "sections.2" })
    );
    if (isNextToAnAdmin) {
      expect(toldToAdmin(VE_MESSAGE_TYPE)).toMatchObject([{ ...HEADER, path: "sections.2" }]);
      expect(open).not.toHaveBeenCalled();
    } else {
      expect(open).toHaveBeenCalledWith(expect.stringContaining("/admin"), "_blank");
    }
  });

  it("frees the toolbar and takes the next operation when the address of the admin the site builds throws", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "fresh", rowsLeft: ["promo", "links", "fresh"] });
    vi.mocked(ctx.buildAdminEditUrl).mockImplementation(() => {
      throw new Error("The site could not build the address");
    });

    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();
    await settle();

    expect(toolbar()?.hasAttribute("aria-busy")).toBe(false);
    operationReply = () => done({ rowsLeft: ["links", "promo", "fresh"] });
    await pointAtARow(links);
    await press(ROW_ACTIONS.up);
    expect(operations()).toHaveLength(2);
  });

  it("offers a link to fill in the new row when the browser blocks the new tab", async () => {
    if (isNextToAnAdmin) return;
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "fresh", rowsLeft: ["promo", "links", "fresh"] });

    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();
    await settle();

    expect(statusLabel()).toBe("Added — fill it in");
    expect(statusLink()?.textContent).toBe("Open");
    expect(undo()).toBeDefined();
  });

  it("adds a row from a template the endpoint offers, and removes it again on Undo", async () => {
    templates = [SALE_PROMO];
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "new", rowsLeft: ["promo", "new", "links"] });

    await press(ROW_ACTIONS.addBefore);
    pickerTabs()[1]?.click();
    pickerCards()[0]?.click();
    await settle();

    expect(operations().at(-1)).toMatchObject({
      operation: {
        beside: "links",
        blockType: "promo",
        side: "before",
        templateId: "t-1",
        type: "add",
      },
    });

    undo()?.click();
    await settle();

    expect(operations().at(-1)).toMatchObject({ operation: { rowId: "new", type: "remove" } });
  });

  it("duplicates a row", async () => {
    await start();
    await pointAtARow(promo);
    operationReply = () => done({ newRowId: "copy", rowsLeft: ["promo", "copy", "links"] });

    await press(ROW_ACTIONS.duplicate);

    expect(operations()).toEqual([
      expect.objectContaining({ operation: { rowId: "promo", type: "duplicate" } }),
    ]);
    expect(statusLabel()).toBe("Saved as a draft of Header");
  });

  it("removes a row once the editor confirmed, and restores it on Undo with the token the endpoint signed", async () => {
    await start();
    await pointAtARow(promo);
    operationReply = () => done({ restoreToken: "signed", rowsLeft: ["links"] });

    await press(ROW_ACTIONS.remove);
    expect(operations()).toEqual([]);
    await press(ROW_ACTIONS.confirmRemoval);

    expect(operations().at(-1)).toMatchObject({ operation: { rowId: "promo", type: "remove" } });

    undo()?.click();
    await settle();

    expect(operations().at(-1)).toMatchObject({
      base: ["links"],
      operation: { token: "signed", type: "restore" },
    });
  });

  it("offers no Undo for a removed row too large for the endpoint to sign, and says so", async () => {
    await start();
    await pointAtARow(promo);
    operationReply = () => done({ cannotBeUndone: true, rowsLeft: ["links"] });

    await press(ROW_ACTIONS.remove);
    await press(ROW_ACTIONS.confirmRemoval);

    expect(statusLabel()).toBe("Removed, too large to undo");
    expect(undo()).toBeUndefined();
  });

  it("hides a row, and shows it again on Undo", async () => {
    await start();
    await pointAtARow(promo);

    await press(ROW_ACTIONS.visibility);

    expect(operations().at(-1)).toMatchObject({
      operation: { hidden: true, rowId: "promo", type: "setVisibility" },
    });

    undo()?.click();
    await settle();

    expect(operations().at(-1)).toMatchObject({
      operation: { hidden: false, rowId: "promo", type: "setVisibility" },
    });
  });

  it("says the rows were changed elsewhere when the endpoint finds other rows than the page knew", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => ({ answer: { reason: "changed", saved: false }, ok: false });

    await press(ROW_ACTIONS.up);

    expect(statusLabel()).toBe("Changed elsewhere, reload the page");
    expect(undo()).toBeUndefined();
    expect(onEdited).not.toHaveBeenCalled();
    expect(toldToAdmin(VE_DOCUMENT_WRITTEN_TYPE)).toEqual([]);
  });

  it("says the rows cannot be changed here when the endpoint refuses a locked document or a field the editor may not update", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => ({ answer: { reason: "not-editable", saved: false }, ok: false });

    await press(ROW_ACTIONS.up);

    expect(statusLabel()).toBe("These rows cannot be changed here");
  });

  it("shows no toolbar for the rows of a document without drafts, and opens its text in the admin", async () => {
    await start();

    await pointAtARow(categoryName);

    expect(asked.filter(({ path }) => path === VE_ROW_OPTIONS_PATH)).toEqual([
      { body: expect.objectContaining({ ...CATEGORY, path: "tags" }), path: VE_ROW_OPTIONS_PATH },
    ]);
    expect(isToolbarShown()).toBe(false);

    const clicked = click(categoryName);

    expect(categoryName.hasAttribute("contenteditable")).toBe(false);
    expect(operations()).toEqual([]);
    expect(toldToAdmin(VE_MESSAGE_TYPE)).toEqual([]);
    expect(open).toHaveBeenCalledTimes(1);
    expect(clicked.defaultPrevented).toBe(!isNextToAnAdmin);
  });

  it("offers nothing and says the rows were changed elsewhere when the document no longer holds a row the page shows, though the endpoint was asked only now", async () => {
    await start();
    rowIds = ["links"];

    await pointAtARow(links);

    expect(isToolbarShown()).toBe(false);
    expect(statusLabel()).toBe("Changed elsewhere, reload the page");
    expect(operations()).toEqual([]);
  });

  it("offers nothing once the rows it showed in the stored order are swapped in the document, when it asks again after a while", async () => {
    await start();
    await pointAtARow(links);
    expect(isToolbarShown()).toBe(true);
    rowIds = ["links", "promo"];
    await vi.advanceTimersByTimeAsync(ROW_OPTIONS_KEPT_MS);

    await pointAtARow(promo);

    expect(isToolbarShown()).toBe(false);
    expect(statusLabel()).toBe("Changed elsewhere, reload the page");
  });

  it("asks for no options of the rows after its own operation, since the answer of the operation tells them", async () => {
    await start();
    await pointAtARow(links);
    const optionsAsked = () => asked.filter(({ path }) => path === VE_ROW_OPTIONS_PATH);
    const askedBefore = optionsAsked().length;
    operationReply = () => done({ rowsLeft: ["links", "promo"] });

    await press(ROW_ACTIONS.up);
    await pointAtARow(promo);
    await pointAtARow(links);

    expect(operations()).toHaveLength(1);
    expect(optionsAsked()).toHaveLength(askedBefore);
    expect(isToolbarShown()).toBe(true);
    expect(button(ROW_ACTIONS.down).disabled).toBe(false);
  });

  it("asks for the options of the rows again after an operation that was refused", async () => {
    await start();
    await pointAtARow(links);
    const optionsAsked = () => asked.filter(({ path }) => path === VE_ROW_OPTIONS_PATH);
    const askedBefore = optionsAsked().length;
    operationReply = () => ({ answer: { ok: false, refusal: "changed" }, ok: true });

    await press(ROW_ACTIONS.up);

    expect(optionsAsked().length).toBeGreaterThan(askedBefore);
  });

  it("keeps the templates it could not get for a while, not asking for them on every look at the rows", async () => {
    templates = null;
    await start();
    const templatesAsked = () => asked.filter(({ path }) => path === VE_BLOCK_TEMPLATES_PATH);
    await pointAtARow(links);
    await pointAtARow(promo);
    await vi.advanceTimersByTimeAsync(ROW_OPTIONS_KEPT_MS);
    await pointAtARow(links);
    expect(templatesAsked()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(BLOCK_TEMPLATES_KEPT_MS);
    await pointAtARow(promo);

    expect(templatesAsked()).toHaveLength(2);
  });

  it("offers no moves, and everything else, for rows the site shows in an order of its own from the start", async () => {
    await start();
    rowIds = ["links", "promo"];

    await pointAtARow(links);

    expect(isToolbarShown()).toBe(true);
    expect(statusLabel()).toBeUndefined();
    expect(button(ROW_ACTIONS.up).disabled).toBe(true);
    expect(button(ROW_ACTIONS.down).disabled).toBe(true);
    expect(button(ROW_ACTIONS.duplicate).disabled).toBe(false);
  });

  it("goes on after its own addition of a row the site renders nothing of", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "empty", rowsLeft: ["promo", "empty", "links"] });
    await press(ROW_ACTIONS.addBefore);
    pickerCards()[0]?.click();
    await settle();
    await settle();

    operationReply = () => done({ rowsLeft: ["promo", "links", "empty"] });
    await press(ROW_ACTIONS.up);

    expect(operations().at(-1)).toMatchObject({
      base: ["promo", "empty", "links"],
      operation: { by: -1, rowId: "links", type: "move" },
    });
  });

  it("says that a new row is not shown on the page when the site renders nothing of it, with the way to open that row in the admin and its Undo", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "empty", rowsLeft: ["promo", "empty", "links"] });
    await press(ROW_ACTIONS.addBefore);
    pickerCards()[0]?.click();
    await settle();
    await settle();

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS * ROW_SHOWN_WAITS);

    expect(statusLabel()).toBe("Added — not shown on this page");
    expect(statusLink()?.textContent).toBe("Open");
    expect(ctx.buildAdminEditUrl).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...HEADER, key: "sections.empty", path: "sections.1" })
    );
    expect(undo()).toBeDefined();
  });

  it("gives the notice of a new row the page does not show the Undo of that row, also after another operation", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "empty", rowsLeft: ["promo", "empty", "links"] });
    await press(ROW_ACTIONS.addBefore);
    pickerCards()[0]?.click();
    await settle();
    await settle();
    await pointAtARow(links);
    operationReply = () => done({ rowsLeft: ["promo", "links", "empty"] });
    await press(ROW_ACTIONS.up);

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS * ROW_SHOWN_WAITS);
    expect(statusLabel()).toBe("Added — not shown on this page");
    operationReply = () => done({ rowsLeft: ["promo", "links"] });
    undo()?.click();
    await settle();

    expect(operations().at(-1)).toMatchObject({ operation: { rowId: "empty", type: "remove" } });
  });

  it("says so as well for a new row the site renders as an element that takes no room, as an item without a label", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "empty", rowsLeft: ["promo", "links", "empty"] });
    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();
    const empty = element("section");
    applyVisualEditingRow(empty, { global: "header" }, "sections", "empty");
    empty.getBoundingClientRect = () => new DOMRect(0, 400, 0, 24);
    links.after(empty);
    await settle();

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS);

    expect(statusLabel()).toBe("Added — not shown on this page");
    expect(statusLink()?.hidden).toBe(false);
  });

  it("says nothing more of a new row the page shows in time", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "copy", rowsLeft: ["promo", "links", "copy"] });
    await press(ROW_ACTIONS.duplicate);
    links.after(
      drawn(
        element(
          "section",
          element(
            "p",
            markedText("Docs", { ...HEADER, key: "sections.copy.title", path: "sections.2.title" })
          )
        ),
        400
      )
    );
    await settle();

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS);

    expect(statusLabel()).not.toBe("Added — not shown on this page");
  });

  it("waits for a page that renders its rows later than usual before it says a new row is not shown", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "copy", rowsLeft: ["promo", "links", "copy"] });
    await press(ROW_ACTIONS.duplicate);

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS);
    expect(statusLabel()).not.toBe("Added — not shown on this page");
    links.after(
      drawn(
        element(
          "section",
          element(
            "p",
            markedText("Docs", { ...HEADER, key: "sections.copy.title", path: "sections.2.title" })
          )
        ),
        400
      )
    );
    await settle();
    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS * ROW_SHOWN_WAITS);

    expect(statusLabel()).not.toBe("Added — not shown on this page");
  });

  it("keeps the placeholder of a new row while the refreshed page still lacks it, asking for the page again, until the row is shown", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "empty", rowsLeft: ["promo", "links", "empty"] });
    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();
    const refreshesAfterTheSave = refreshesAsked();
    links.replaceWith(links);
    await settle();

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS * (ROW_SHOWN_WAITS - 1));

    expect(placeholders()).toHaveLength(1);
    expect(statusLabel()).not.toBe("Added — not shown on this page");
    expect(refreshesAsked() - refreshesAfterTheSave).toBe(ROW_SHOWN_WAITS - 1);

    links.after(
      drawn(
        element(
          "section",
          element(
            "p",
            markedText("New", { ...HEADER, key: "sections.empty.title", path: "sections.2.title" })
          )
        ),
        400
      )
    );
    await settle();

    expect(placeholders()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS * ROW_SHOWN_WAITS);
    expect(statusLabel()).not.toBe("Added — not shown on this page");
  });

  it("says a new row is not shown, and takes its placeholder away, only once the page asked again after every wait still lacks it", async () => {
    await start();
    await pointAtARow(links);
    operationReply = () => done({ newRowId: "empty", rowsLeft: ["promo", "links", "empty"] });
    await press(ROW_ACTIONS.addAfter);
    pickerCards()[0]?.click();
    await settle();
    links.replaceWith(links);
    await settle();

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS * (ROW_SHOWN_WAITS - 1));
    expect(placeholders()).toHaveLength(1);
    expect(statusLabel()).not.toBe("Added — not shown on this page");

    await vi.advanceTimersByTimeAsync(ROW_SHOWN_OR_TOLD_MS);

    expect(statusLabel()).toBe("Added — not shown on this page");
    expect(placeholders()).toHaveLength(0);
  });

  it("shows no toolbar when the page leaves other documents to the admin", async () => {
    await start();
    ctx.otherDocuments = "admin";

    await pointAtARow(links);

    expect(isToolbarShown()).toBe(false);
    expect(operations()).toEqual([]);
  });
});
