import {
  type Mock,
  type MockInstance,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { type Overlay, type OverlayCtx, createOverlay } from "../../src/client/createOverlay";

import { TARGET_REGISTERED_WITHIN_MS } from "../../src/client/overlay/editTargets";
import { EDIT_SAVE_PAUSE_MS } from "../../src/client/inlineEditing/editTransport";
import {
  EDIT_RESUMED_WITHIN_MS,
  ADMIN_ANSWER_GRACE_MS,
  SAVES_ON_DISPOSE_TIME_LIMIT_MS,
} from "../../src/client/inlineEditing/inlineEditing";
import { DATA_VE_SAVE_STATUS_ATTR } from "../../src/client/inlineEditing/saveStatus";
import { DATA_VE_EDITING_ATTR } from "../../src/client/inlineEditing/textEditing";
import { DATA_VE_OWNER_ATTR } from "../../src/client/overlay/constants";
import { applyVisualEditingField } from "../../src/client/visualEditingField";
import {
  VE_DOCUMENTS_PATH,
  VE_DOCUMENT_SAVED_TYPE,
  VE_DOCUMENT_WRITTEN_TYPE,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_FIELD_EDIT_TYPE,
  VE_FIELD_SNAPSHOT_TYPE,
  VE_MESSAGE_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
} from "../../src/shared/protocol";

import { markedText, markedTextNode } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import {
  ADMIN_ORIGIN,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
  stubOpenerWindow,
} from "../support/previewWindow";

const PAYLOAD_API = "https://cms.example.com/api";

const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;

const stega = (visible: string, path = "title", document: object = PAGE) =>
  markedText(visible, { ...PAGE, ...document, path });

const statusLabel = () =>
  document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)?.shadowRoot?.querySelector("span")
    ?.textContent;

const messagesOfType = (post: Mock, type: string) =>
  post.mock.calls.map(([message]) => message as { type: string }).filter((m) => m.type === type);

const type = (element: HTMLElement, text: string) => {
  (element.firstChild as Text).data = text;
  element.dispatchEvent(new Event("input", { bubbles: true }));
};

const textIn = (element: Element) =>
  Array.from(element.childNodes).find(
    (node): node is Text => node instanceof Text && node.data.trim() !== ""
  ) as Text;

const typeInto = (element: HTMLElement, text: string) => {
  textIn(element).data = text;
  element.dispatchEvent(new Event("input", { bubbles: true }));
};

const press = (element: HTMLElement, key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, ...init });
  element.dispatchEvent(event);
  return event;
};

const paste = (element: HTMLElement, text: string) => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: { getData: (format: string) => (format === "text/plain" ? text : "") },
  });
  element.dispatchEvent(event);
  return event;
};

const inputBefore = (element: HTMLElement, init: InputEventInit) => {
  const event = new InputEvent("beforeinput", { bubbles: true, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
};

const flushMutations = () => vi.advanceTimersByTimeAsync(0);

const pause = () => vi.advanceTimersByTimeAsync(EDIT_SAVE_PAUSE_MS);

const indentedText = (edited: string) => `\n                    ${edited}\n                  `;

const indentedTo = (edited: string, indent: number) => `\n${" ".repeat(indent)}${edited}\n  `;

describe("editing text on the page", () => {
  let main: HTMLElement;
  let heading: HTMLElement;
  let overlay: Overlay;
  let ctx: OverlayCtx;
  let fetchEndpoint: Mock;
  let open: MockInstance<typeof window.open>;

  const render = (text: string, tag = "p") => {
    const element = document.createElement(tag);
    element.textContent = text;
    main.append(element);
    return element;
  };

  const start = (overrides: Partial<OverlayCtx> = {}) => {
    ctx = overlayCtx({
      inlineEditing: true,
      instantPreview: true,
      locale: "en",
      mode: "hover",
      payloadApi: PAYLOAD_API,
      ...overrides,
    });
    overlay = createOverlay(main, () => ctx);
  };

  const sentToEndpoint = () =>
    fetchEndpoint.mock.calls
      .filter(([url]) => String(url).endsWith(VE_FIELD_EDIT_PATH))
      .map(([, init]) => JSON.parse((init as RequestInit).body as string));

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    heading = render(stega("Hello"), "h1");
    fetchEndpoint = vi.fn(() =>
      Promise.resolve({ json: () => Promise.resolve({ saved: true }), ok: true } as Response)
    );
    vi.stubGlobal("fetch", fetchEndpoint);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    overlay.dispose();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    open.mockRestore();
    document.getSelection()?.removeAllRanges();
    vi.useRealTimers();
  });

  describe("on a page of its own", () => {
    beforeEach(() => start());

    describe.each(["hover", "always"] as const)(
      "in %s mode, a click beside the line of text",
      (mode) => {
        const LINE = { bottom: 159, left: 116, right: 482, top: 142 };

        beforeEach(() => {
          overlay.dispose();
          start({ mode });
          Object.assign(document, {
            caretPositionFromPoint: (x: number) => ({
              offset: x > LINE.left + 4 && x < LINE.right ? textIn(heading).data.length : 0,
              offsetNode: textIn(heading),
            }),
          });
          Object.assign(Range.prototype, {
            getClientRects: () => [new DOMRect(LINE.left, LINE.top, 366, 17)],
          });
        });

        afterEach(() => {
          Reflect.deleteProperty(document, "caretPositionFromPoint");
          Reflect.deleteProperty(Range.prototype, "getClientRects");
        });

        it("puts the caret at the end of the text when it lands right of the line", () => {
          click(heading, { clientX: 495, clientY: 151 });

          expect(document.getSelection()?.anchorOffset).toBe(textIn(heading).data.length);
        });

        it("puts the caret at the start of the text when it lands left of the line", () => {
          click(heading, { clientX: 90, clientY: 151 });

          expect(document.getSelection()?.anchorOffset).toBe(0);
        });
      }
    );

    it("lets the editor type into the text a click lands on", () => {
      const event = click(heading);

      expect(heading.getAttribute("contenteditable")).toBe("true");
      expect(heading.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      expect(heading.getAttribute("spellcheck")).toBe("false");
      expect(event.defaultPrevented).toBe(true);
      expect(open).not.toHaveBeenCalled();
    });

    it("edits a line of text on a click anywhere in the block it fills", () => {
      const block = document.createElement("h2");
      const line = document.createElement("span");
      line.style.display = "inline";
      line.textContent = stega("Title", "subtitle");
      block.append(line);
      main.append(block);
      overlay.dispose();
      start();

      const event = click(block);

      expect(line.getAttribute("contenteditable")).toBe("true");
      expect(event.defaultPrevented).toBe(true);
    });

    it("edits on a click beside the text of a button, and leaves a click on an icon of the button to the page", () => {
      const control = document.createElement("button");
      const label = document.createElement("span");
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      label.textContent = stega("Question", "question");
      control.append(label, icon);
      main.append(control);
      overlay.dispose();
      start();

      const onTheIcon = click(icon);

      expect(onTheIcon.defaultPrevented).toBe(false);
      expect(label.hasAttribute("contenteditable")).toBe(false);
      expect(open).not.toHaveBeenCalled();

      const besideTheText = click(control);

      expect(besideTheText.defaultPrevented).toBe(true);
      expect(label.getAttribute("contenteditable")).toBe("true");
    });

    it("leaves a click on another control inside a link to the page, and edits on a click on the empty part of the link", () => {
      const card = document.createElement("a");
      card.href = "#card";
      const label = document.createElement("div");
      const inner = document.createElement("button");
      const empty = document.createElement("div");
      label.textContent = stega("Lunacy Audio", "title");
      card.append(label, inner, empty);
      main.append(card);
      overlay.dispose();
      start();

      click(inner);

      expect(label.hasAttribute("contenteditable")).toBe(false);

      const event = click(empty);

      expect(event.defaultPrevented).toBe(true);
      expect(label.getAttribute("contenteditable")).toBe("true");
    });

    it("keeps the pointer for the text of a link whose layer covers its row, and shows a caret in transparent text", () => {
      const control = document.createElement("a");
      control.href = "#panel";
      const label = document.createElement("span");
      label.style.color = "transparent";
      label.textContent = stega("Headless CMS", "title");
      control.append(label);
      main.append(control);
      overlay.dispose();
      start();

      click(label);

      const style = document.querySelector("#ve-inline-editing-style")?.textContent ?? "";
      expect(style).toContain(":has([data-ve-editing])::before");
      expect(style).toContain("-webkit-user-drag:none");
      expect(label.getAttribute("data-ve-editing")).toBe("caret");
      expect(style).toContain('[data-ve-editing="caret"]{caret-color:');
    });

    describe("inside a menu of the site that moves the focus with the keyboard", () => {
      let menu: HTMLElement;
      let features: HTMLAnchorElement;
      let blog: HTMLAnchorElement;
      let heardByTheMenu: string[];

      beforeEach(() => {
        menu = document.createElement("nav");
        features = document.createElement("a");
        features.href = "#features";
        features.textContent = stega("Features", "features");
        blog = document.createElement("a");
        blog.href = "#blog";
        blog.textContent = "Blog";
        menu.append(features, blog);
        main.append(menu);
        heardByTheMenu = [];
        const moveFocus = (event: KeyboardEvent) => {
          heardByTheMenu.push(`${event.type} ${event.key}`);
          if (event.type === "keydown" && event.key === "End") blog.focus();
        };
        for (const name of ["keydown", "keypress", "keyup"]) {
          menu.addEventListener(name, moveFocus as EventListener);
        }
        overlay.dispose();
        start();
        click(features);
      });

      it.each(["End", "Home", "ArrowRight", "ArrowDown", "PageDown", " ", "a", "Tab"])(
        "keeps %j from the handlers of the menu while the text is edited",
        (key) => {
          for (const eventType of ["keydown", "keypress", "keyup"]) {
            features.dispatchEvent(
              new KeyboardEvent(eventType, { bubbles: true, cancelable: true, key })
            );
          }

          expect(heardByTheMenu).toEqual([]);
          expect(document.activeElement).toBe(features);
        }
      );

      it("keeps the keys from a handler of the whole document too", () => {
        const heardByTheDocument = vi.fn();
        document.addEventListener("keydown", heardByTheDocument);

        press(features, "End");
        document.removeEventListener("keydown", heardByTheDocument);

        expect(heardByTheDocument).not.toHaveBeenCalled();
      });

      it("leaves a shortcut with Cmd or Ctrl to the page, and keeps Escape working for the edit", () => {
        press(features, "s", { metaKey: true });
        press(features, "s", { ctrlKey: true });
        const escape = press(features, "Escape");

        expect(heardByTheMenu).toEqual(["keydown s", "keydown s"]);
        expect(escape.defaultPrevented).toBe(true);
        expect(features.hasAttribute("contenteditable")).toBe(false);
      });

      it("leaves the keys to the menu again once the edit ended", () => {
        press(features, "Enter");

        press(features, "End");

        expect(heardByTheMenu).toEqual(["keydown End"]);
        expect(document.activeElement).toBe(blog);
      });
    });

    describe("beside an icon the editor cannot change", () => {
      let line: HTMLElement;
      let icon: SVGSVGElement;

      const showLine = (text: string, marker: object = {}) => {
        line = document.createElement("h2");
        icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.setAttribute("contenteditable", "false");
        line.append(icon, stega(text, "line", marker));
        main.append(line);
        overlay.dispose();
        start();
        click(line);
      };

      const deleteBack = (inputType: string, from: number, to: number) => {
        const lineText = textIn(line);
        document.getSelection()?.collapse(lineText, to);
        const reach = document.createRange();
        reach.setStart(lineText, from);
        reach.setEnd(lineText, to);
        const event = new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType,
        });
        Object.defineProperty(event, "getTargetRanges", { value: () => [reach] });
        line.dispatchEvent(event);
        return event;
      };

      it("keeps the space a value starts with beside the icon when the editor changes it", async () => {
        showLine(" Read more");

        typeInto(line, " Read more now");
        press(line, "Enter");
        await flushMutations();

        expect(sentToEndpoint().map(({ base, value }) => [base, value])).toEqual([
          [" Read more", " Read more now"],
        ]);
        expect(line.textContent).toBe(" Read more now");
      });

      it("keeps the space the editor put at the start of the value when the text is edited again before the page renders it", async () => {
        showLine("Read more");
        typeInto(line, " Read more");
        await flushMutations();
        press(line, "Enter");
        await flushMutations();

        click(line);
        typeInto(line, " Read more now");
        press(line, "Enter");
        await flushMutations();

        expect(sentToEndpoint().map(({ base, value }) => [base, value])).toEqual([
          ["Read more", " Read more"],
          [" Read more", " Read more now"],
        ]);
      });

      it("keeps the space a value ends with before the badge after it when the editor changes it", async () => {
        line = document.createElement("h2");
        const badge = document.createElement("i");
        line.append(stega("Read more ", "line"), badge);
        main.append(line);
        overlay.dispose();
        start();
        click(line);

        typeInto(line, "Read on ");
        press(line, "Enter");
        await flushMutations();

        expect(sentToEndpoint().map(({ base, value }) => [base, value])).toEqual([
          ["Read more ", "Read on "],
        ]);
        expect(line.textContent).toBe("Read on ");
      });

      it("leaves out of the value the whitespace the page puts around it, and keeps the whitespace of the value", async () => {
        line = document.createElement("h2");
        line.append(icon, `\n  ${stega(" Read more ", "line")}\n`);
        main.append(line);
        overlay.dispose();
        start();
        click(line);

        typeInto(line, "\n   Read on \n");
        press(line, "Enter");
        await flushMutations();

        expect(sentToEndpoint().map(({ base, value }) => [base, value])).toEqual([
          [" Read more ", " Read on "],
        ]);
        expect(line.textContent).toBe("\n   Read on \n");
      });

      it("never saves the whitespace of the page around the value once a deletion took part of it", async () => {
        line = document.createElement("h2");
        icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        line.append(icon, `\n    ${stega("Headless CMS", "line")}\n  `);
        main.append(line);
        overlay.dispose();
        start();
        click(line);

        typeInto(line, "\n   HeXadless CMS\n  ");
        press(line, "Enter");
        await flushMutations();

        expect(sentToEndpoint().map(({ value }) => value)).toEqual(["HeXadless CMS"]);
      });

      it("leaves in place a text a script of the page adds beside the edited text, and removes the text the editor typed apart", async () => {
        showLine("Hero title");
        const lineText = textIn(line);
        const typed = document.createTextNode(" now");
        lineText.after(typed);
        line.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
        const added = document.createTextNode("");
        line.append(added);

        press(line, "Enter");
        await flushMutations();

        expect(Array.from(line.childNodes)).toEqual([icon, lineText, added]);
        expect(lineText.data).toBe("Hero title now");
      });

      it("leaves deleting a word inside the text to the browser", () => {
        showLine("Hero foo.bar here");
        const lineText = textIn(line);
        const end = lineText.data.indexOf("bar") + "bar".length;

        const event = deleteBack("deleteWordBackward", end - "bar".length, end);

        expect(event.defaultPrevented).toBe(false);
        expect(lineText.data).toContain("Hero foo.bar here");
      });

      it.each(["deleteWordBackward", "deleteSoftLineBackward"])(
        "keeps the icon when %s reaches the start of the text",
        async (inputType) => {
          showLine("Hero title");
          const lineText = textIn(line);
          const hero = lineText.data.indexOf("Hero");

          const event = deleteBack(inputType, hero, hero + "Hero ".length);
          press(line, "Enter");
          await flushMutations();

          expect(event.defaultPrevented).toBe(true);
          expect(Array.from(line.childNodes)).toEqual([icon, lineText]);
          expect(sentToEndpoint().map(({ value }) => value)).toEqual(["title"]);
        }
      );

      it("stops deleting a line at the line break of a text of several lines", () => {
        showLine("First line\nSecond line", { multiline: true });
        const lineText = textIn(line);
        const second = lineText.data.indexOf("Second");

        const event = deleteBack("deleteHardLineBackward", second, second + "Second".length);

        expect(event.defaultPrevented).toBe(false);
        expect(press(line, "Backspace", { metaKey: true }).defaultPrevented).toBe(false);
      });

      it.each(["deleteWordBackward", "deleteSoftLineBackward", "deleteHardLineBackward"])(
        "leaves %s at the start of a line of a text of several lines to the browser, which takes only the line break before it",
        (inputType) => {
          showLine("First line\nSecond line", { multiline: true });
          const lineText = textIn(line);
          const second = lineText.data.indexOf("Second");
          document.getSelection()?.collapse(lineText, second);

          const key = press(line, "Backspace", { altKey: true });
          const event = deleteBack(inputType, second - 1, second);

          expect([key.defaultPrevented, event.defaultPrevented]).toEqual([false, false]);
          expect(Array.from(line.childNodes)).toEqual([icon, lineText]);
          expect(lineText.data).toBe("First line\nSecond line");
        }
      );

      it("keeps Option and Backspace at the start of the first line of a text of several lines from the icon", () => {
        showLine("First line\nSecond line", { multiline: true });
        const lineText = textIn(line);
        document.getSelection()?.collapse(lineText, 0);

        const key = press(line, "Backspace", { altKey: true });
        const event = deleteBack("deleteWordBackward", 0, 0);

        expect([key.defaultPrevented, event.defaultPrevented]).toEqual([true, true]);
        expect(Array.from(line.childNodes)).toEqual([icon, lineText]);
      });

      it.each([
        ["not cancelable", { cancelable: false }],
        ["composed by an input method", { isComposing: true }],
      ])("leaves a deletion that is %s to the browser", (_, init) => {
        showLine("Hero title");
        const lineText = textIn(line);
        const reach = document.createRange();
        reach.setStart(lineText, 0);
        reach.setEnd(lineText, "Hero ".length);
        const event = new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "deleteWordBackward",
          ...init,
        });
        Object.defineProperty(event, "getTargetRanges", { value: () => [reach] });

        line.dispatchEvent(event);

        expect(lineText.data).toBe("Hero title");
      });

      describe("when the browser gives no range of what a deletion would change", () => {
        let badge: HTMLElement;
        let reachOfModify: number;

        const deleteWithoutRanges = (inputType: string, caret: number) => {
          document.getSelection()?.collapse(textIn(line), caret);
          const event = new InputEvent("beforeinput", {
            bubbles: true,
            cancelable: true,
            inputType,
          });
          Object.defineProperty(event, "getTargetRanges", { value: () => [] });
          line.dispatchEvent(event);
          return event;
        };

        beforeEach(() => {
          showLine("Hero title");
          badge = document.createElement("span");
          badge.textContent = "NEW";
          line.append(badge);
          overlay.dispose();
          start();
          click(line);
          Object.defineProperty(Selection.prototype, "modify", {
            configurable: true,
            value(this: Selection) {
              this.extend(textIn(line), reachOfModify);
            },
          });
        });

        afterEach(() => Reflect.deleteProperty(Selection.prototype, "modify"));

        it("deletes the word up to the start of the text and keeps the icon before it", () => {
          reachOfModify = 0;

          const event = deleteWithoutRanges("deleteWordBackward", "He".length);

          const selection = document.getSelection() as Selection;
          expect(event.defaultPrevented).toBe(true);
          expect(Array.from(line.childNodes)).toEqual([icon, textIn(line), badge]);
          expect(textIn(line).data).toBe("ro title");
          expect([selection.focusNode, selection.focusOffset]).toEqual([textIn(line), 0]);
        });

        it("deletes the word up to the end of the text and keeps the badge after it", () => {
          reachOfModify = "Hero title".length;

          const event = deleteWithoutRanges("deleteWordForward", "Hero ti".length);

          expect(event.defaultPrevented).toBe(true);
          expect(Array.from(line.childNodes)).toEqual([icon, textIn(line), badge]);
          expect(textIn(line).data).toBe("Hero ti");
        });

        it("leaves a word the browser would delete inside the text to it, with the caret where it was", () => {
          reachOfModify = "Hero ".length;

          const event = deleteWithoutRanges("deleteWordForward", "Hero ti".length);

          const selection = document.getSelection() as Selection;
          expect(event.defaultPrevented).toBe(false);
          expect(textIn(line).data).toBe("Hero title");
          expect([selection.anchorOffset, selection.focusOffset]).toEqual([
            "Hero ti".length,
            "Hero ti".length,
          ]);
        });

        it("brings back the text a deletion kept in the text took on an undo, and deletes it again on a redo", async () => {
          reachOfModify = 0;
          deleteWithoutRanges("deleteWordBackward", "He".length);

          const undo = inputBefore(line, { inputType: "historyUndo" });

          expect(undo.defaultPrevented).toBe(true);
          expect(Array.from(line.childNodes)).toEqual([icon, textIn(line), badge]);
          expect(textIn(line).data).toBe("Hero title");

          inputBefore(line, { inputType: "historyRedo" });
          press(line, "Enter");
          await flushMutations();

          expect(textIn(line).data).toBe("ro title");
          expect(sentToEndpoint().map(({ value }) => value)).toEqual(["ro title"]);
        });

        it("undoes the typing and the deletion one step at a time with Cmd+Z and sends what is shown", async () => {
          reachOfModify = 0;
          deleteWithoutRanges("deleteWordBackward", "He".length);
          typeInto(line, "Xro title");

          const firstUndo = press(line, "z", { metaKey: true });

          expect(firstUndo.defaultPrevented).toBe(true);
          expect(textIn(line).data).toBe("ro title");

          press(line, "z", { metaKey: true });
          press(line, "z", { metaKey: true });

          expect(textIn(line).data).toBe("Hero title");

          press(line, "z", { metaKey: true, shiftKey: true });
          press(line, "Enter");
          await flushMutations();

          const selection = document.getSelection() as Selection;
          expect(textIn(line).data).toBe("ro title");
          expect([selection.focusNode, selection.focusOffset]).toEqual([textIn(line), 0]);
          expect(sentToEndpoint().map(({ value }) => value)).toEqual(["ro title"]);
        });

        it("undoes letters typed in a row in one step, and apart from the letters typed before the editor moved the caret", () => {
          const lineText = textIn(line);
          const typeAt = (text: string, caret: number) => {
            lineText.data = text;
            document.getSelection()?.collapse(lineText, caret);
            line.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
            document.dispatchEvent(new Event("selectionchange"));
          };
          typeAt("Hero titleX", "Hero titleX".length);
          typeAt("Hero titleXZ", "Hero titleXZ".length);
          press(line, "z", { metaKey: true });

          expect(textIn(line).data).toBe("Hero title");

          typeAt("Hero titleX", "Hero titleX".length);
          document.getSelection()?.collapse(lineText, 0);
          document.dispatchEvent(new Event("selectionchange"));
          typeAt("YHero titleX", 1);

          press(line, "z", { metaKey: true });

          expect(textIn(line).data).toBe("Hero titleX");
        });

        it("leaves an undo during a composition of an input method to the browser", () => {
          reachOfModify = 0;
          deleteWithoutRanges("deleteWordBackward", "He".length);

          const undo = inputBefore(line, { inputType: "historyUndo", isComposing: true });

          expect(undo.defaultPrevented).toBe(false);
          expect(textIn(line).data).toBe("ro title");
        });

        it("undoes the text of a composition of an input method in one step", () => {
          const lineText = textIn(line);
          for (const composed of ["Hero titleか", "Hero titleかな", "Hero title仮名"]) {
            lineText.data = composed;
            document.getSelection()?.collapse(lineText, composed.length);
            line.dispatchEvent(
              new InputEvent("input", {
                bubbles: true,
                inputType: "insertCompositionText",
                isComposing: true,
              })
            );
          }

          press(line, "z", { metaKey: true });

          expect(textIn(line).data).toBe("Hero title");
        });

        it("brings the text back with Ctrl+Z after a deletion took all of it and the browser dropped its empty text node", async () => {
          reachOfModify = 0;
          deleteWithoutRanges("deleteWordBackward", "Hero title".length);
          for (const node of Array.from(line.childNodes)) {
            if (node instanceof Text) node.remove();
          }
          await flushMutations();

          press(line, "z", { ctrlKey: true });
          press(line, "Enter");
          await flushMutations();

          expect(sentToEndpoint().map(({ value }) => value)).toEqual(["Hero title"]);
          expect(line.textContent).toBe("Hero titleNEW");
          expect(Array.from(line.childNodes).map((node) => node.nodeName)).toEqual([
            "svg",
            "#text",
            "SPAN",
          ]);
        });

        it("puts back the elements beside the text when the browser deleted them with it", () => {
          Reflect.deleteProperty(Selection.prototype, "modify");
          const lineText = textIn(line);

          const event = deleteWithoutRanges("deleteWordBackward", "He".length);
          icon.remove();
          badge.remove();
          lineText.deleteData(0, "He".length);
          line.dispatchEvent(new InputEvent("input", { bubbles: true }));

          expect(event.defaultPrevented).toBe(false);
          expect(Array.from(line.childNodes)).toEqual([icon, lineText, badge]);
        });
      });
    });

    describe("in a line that holds other elements", () => {
      let line: HTMLElement;
      let tag: HTMLElement;
      let icon: HTMLImageElement;

      beforeEach(() => {
        line = document.createElement("div");
        tag = document.createElement("span");
        icon = document.createElement("img");
        tag.append(icon, stega("SCALE EASILY", "tag"));
        line.append(`\n  ${stega("OUR FIRST RELEASE", "line")} `, tag);
        main.append(line);
        overlay.dispose();
        start();
      });

      it("edits the text of a line and the tag inside it apart, each in its own field", async () => {
        const lineText = textIn(line);
        const tagText = textIn(tag);

        const onTheLine = click(line);
        typeInto(line, "OUR NEXT RELEASE");
        press(line, "Enter");
        click(tag);
        typeInto(tag, "SCALE FAST");
        press(tag, "Enter");
        await flushMutations();

        expect(onTheLine.defaultPrevented).toBe(true);
        expect(Array.from(line.childNodes)).toEqual([lineText, tag]);
        expect(Array.from(tag.childNodes)).toEqual([icon, tagText]);
        expect(line.textContent).toBe("\n  OUR NEXT RELEASE SCALE FAST");
        expect(sentToEndpoint().map(({ base, key, value }) => [key, base, value])).toEqual([
          ["line", "OUR FIRST RELEASE", "OUR NEXT RELEASE"],
          ["tag", "SCALE EASILY", "SCALE FAST"],
        ]);
        expect(open).not.toHaveBeenCalled();
      });

      it("makes the line editable and keeps the elements beside its text out of the edit", () => {
        click(line);

        expect(line.getAttribute("contenteditable")).toBe("true");
        expect(tag.getAttribute("contenteditable")).toBe("false");

        press(line, "Escape");

        expect(line.hasAttribute("contenteditable")).toBe(false);
        expect(tag.hasAttribute("contenteditable")).toBe(false);
      });

      it("keeps a deletion that would reach into the elements beside the text from happening", () => {
        click(line);
        const reach = document.createRange();
        reach.setStart(textIn(line), 0);
        reach.setEnd(tag, 1);
        const event = new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "deleteContentForward",
        });
        Object.defineProperty(event, "getTargetRanges", { value: () => [reach] });

        line.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
      });

      it("lets a deletion within the text happen", () => {
        click(line);
        const reach = document.createRange();
        reach.setStart(textIn(line), 4);
        reach.setEnd(textIn(line), 5);
        const event = new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType: "deleteContentBackward",
        });
        Object.defineProperty(event, "getTargetRanges", { value: () => [reach] });

        line.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
      });

      describe("when the browser gives no range of what an input would change", () => {
        const withoutTargetRanges = (inputType: string) => {
          const event = new InputEvent("beforeinput", {
            bubbles: true,
            cancelable: true,
            inputType,
          });
          Object.defineProperty(event, "getTargetRanges", { value: () => [] });
          line.dispatchEvent(event);
          return event;
        };

        const putCaretAt = (offset: number) => {
          click(line);
          document.getSelection()?.collapse(textIn(line), offset);
        };

        const startOfTheText = () => textIn(line).data.indexOf("OUR");

        const endOfTheText = () => textIn(line).data.indexOf("RELEASE") + "RELEASE".length;

        it.each([
          "deleteContentBackward",
          "deleteWordBackward",
          "deleteSoftLineBackward",
          "deleteHardLineBackward",
        ])("keeps %s at the start of the text from deleting the element before it", (inputType) => {
          putCaretAt(startOfTheText());

          expect(withoutTargetRanges(inputType).defaultPrevented).toBe(true);
        });

        it.each([
          "deleteContentForward",
          "deleteWordForward",
          "deleteSoftLineForward",
          "deleteHardLineForward",
        ])("keeps %s at the end of the text from deleting the element after it", (inputType) => {
          putCaretAt(endOfTheText());

          expect(withoutTargetRanges(inputType).defaultPrevented).toBe(true);
        });

        it("keeps Backspace at the start and Delete at the end of the text to the text", () => {
          putCaretAt(startOfTheText());
          const backspace = press(line, "Backspace");
          putCaretAt(endOfTheText());
          const forwardDelete = press(line, "Delete");

          expect([backspace.defaultPrevented, forwardDelete.defaultPrevented]).toEqual([
            true,
            true,
          ]);
        });

        it.each([
          [
            "Delete",
            "before",
            { caret: () => 1, edge: startOfTheText, inputType: "deleteContentForward" },
          ],
          [
            "Backspace",
            "after",
            {
              caret: () => endOfTheText() + 1,
              edge: endOfTheText,
              inputType: "deleteContentBackward",
            },
          ],
        ])(
          "lets %s with the caret in the whitespace the page puts %s the value delete from the edge of the value",
          (key, _, { caret, edge, inputType }) => {
            putCaretAt(caret());

            const keyEvent = press(line, key);
            const inputEvent = withoutTargetRanges(inputType);

            const selection = document.getSelection() as Selection;
            expect([keyEvent.defaultPrevented, inputEvent.defaultPrevented]).toEqual([
              false,
              false,
            ]);
            expect([selection.focusNode, selection.focusOffset]).toEqual([textIn(line), edge()]);
          }
        );

        it("lets Backspace and Delete in the middle of the text happen", () => {
          putCaretAt(startOfTheText() + 3);

          expect(press(line, "Backspace").defaultPrevented).toBe(false);
          expect(press(line, "Delete").defaultPrevented).toBe(false);
          expect(withoutTargetRanges("deleteContentBackward").defaultPrevented).toBe(false);
          expect(withoutTargetRanges("deleteContentForward").defaultPrevented).toBe(false);
        });

        describe("and the editor changes more than the text", () => {
          let changed: [string, string | undefined, string][];

          const selectBeyondTheText = () => {
            click(line);
            document.getSelection()?.setBaseAndExtent(textIn(line), startOfTheText(), tag, 1);
          };

          beforeEach(() => {
            changed = [];
            const execCommand = vi.fn((command: string, _ui: boolean, value?: string) => {
              changed.push([command, value, document.getSelection()?.toString() ?? ""]);
              return true;
            });
            Object.assign(document, { execCommand });
          });

          afterEach(() => Reflect.deleteProperty(document, "execCommand"));

          it("types over the text alone when the selection reaches into the elements beside it", () => {
            selectBeyondTheText();
            const event = new InputEvent("beforeinput", {
              bubbles: true,
              cancelable: true,
              data: "X",
              inputType: "insertText",
            });
            Object.defineProperty(event, "getTargetRanges", { value: () => [] });

            line.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(changed).toEqual([["insertText", "X", "OUR FIRST RELEASE"]]);
          });

          it("deletes the text alone when the selection reaches into the elements beside it", () => {
            const lineText = textIn(line);
            selectBeyondTheText();

            expect(withoutTargetRanges("deleteContentBackward").defaultPrevented).toBe(true);
            expect(changed).toEqual([]);
            expect(Array.from(line.childNodes)).toEqual([lineText, tag]);
            expect(lineText.data).toBe("\n   ");
          });

          it.each([
            ["Option and Backspace", "Backspace", { altKey: true }],
            ["Control and Backspace", "Backspace", { ctrlKey: true }],
            ["Command and Backspace", "Backspace", { metaKey: true }],
            ["Option and Delete", "Delete", { altKey: true }],
            ["Command and Delete", "Delete", { metaKey: true }],
          ])("leaves %s inside the text to the browser", (_, key, modifiers) => {
            putCaretAt(startOfTheText() + "OUR FIRST REL".length);

            expect(press(line, key, modifiers).defaultPrevented).toBe(false);
            expect(changed).toEqual([]);
          });

          it("deletes nothing with Option and Backspace at the start of the text", () => {
            putCaretAt(startOfTheText());

            expect(press(line, "Backspace", { altKey: true }).defaultPrevented).toBe(true);
            expect(changed).toEqual([]);
          });

          it("deletes the part of the text in the range the browser would delete beyond it", () => {
            putCaretAt(startOfTheText() + "OUR FIRST REL".length);
            const reach = document.createRange();
            reach.setStart(textIn(line), startOfTheText() + "OUR FIRST REL".length);
            reach.setEnd(tag, 1);
            const event = new InputEvent("beforeinput", {
              bubbles: true,
              cancelable: true,
              inputType: "deleteSoftLineForward",
            });
            Object.defineProperty(event, "getTargetRanges", { value: () => [reach] });

            line.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(changed).toEqual([]);
            expect(textIn(line).data).toBe("\n  OUR FIRST REL ");
            expect(Array.from(line.childNodes)).toEqual([textIn(line), tag]);
          });

          it("types text the editor types in the whitespace before the value at the start of the value", () => {
            putCaretAt(0);
            const typed: number[] = [];
            Object.assign(document, {
              execCommand: vi.fn(() => {
                typed.push(document.getSelection()?.anchorOffset ?? -1);
                return true;
              }),
            });
            const event = new InputEvent("beforeinput", {
              bubbles: true,
              cancelable: true,
              data: "Very ",
              inputType: "insertText",
            });
            Object.defineProperty(event, "getTargetRanges", { value: () => [] });

            line.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(typed).toEqual([startOfTheText()]);
          });

          it("keeps the whitespace before the value out of it when a selection starts there", async () => {
            const lineText = textIn(line);
            click(line);
            document.getSelection()?.setBaseAndExtent(lineText, 0, lineText, startOfTheText() + 3);
            const event = new InputEvent("beforeinput", {
              bubbles: true,
              cancelable: true,
              data: "THE",
              inputType: "insertText",
            });
            Object.defineProperty(event, "getTargetRanges", { value: () => [] });

            line.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(changed).toEqual([["insertText", "THE", "OUR"]]);
          });

          it("takes an undo and a redo itself, so the browser undoes nothing it did not do", () => {
            selectBeyondTheText();

            expect(withoutTargetRanges("historyUndo").defaultPrevented).toBe(true);
            expect(withoutTargetRanges("historyRedo").defaultPrevented).toBe(true);
            expect(changed).toEqual([]);
          });
        });

        it("keeps a new paragraph from splitting the line", () => {
          putCaretAt(startOfTheText() + 3);

          expect(withoutTargetRanges("insertParagraph").defaultPrevented).toBe(true);
        });
      });

      it("keeps the caret after the typed text when the page renders it again with the whitespace the browser dropped", async () => {
        click(line);
        const lineText = textIn(line);
        lineText.data = "OUR FIRST RELEASEX ";
        document.getSelection()?.collapse(lineText, "OUR FIRST RELEASEX".length);
        line.dispatchEvent(new Event("input", { bubbles: true }));

        lineText.data = `\n  ${stega("OUR FIRST RELEASEX", "line")} `;
        await flushMutations();

        const selection = document.getSelection() as Selection;
        expect(lineText.data).toBe("\n  OUR FIRST RELEASEX ");
        expect([selection.focusNode, selection.focusOffset]).toEqual([
          lineText,
          "\n  OUR FIRST RELEASEX".length,
        ]);
      });

      it("narrows a selection of the whole line to its text", () => {
        click(line);
        document.getSelection()?.selectAllChildren(line);

        document.dispatchEvent(new Event("selectionchange"));

        const selection = document.getSelection() as Selection;
        expect([selection.anchorNode, selection.focusNode]).toEqual([textIn(line), textIn(line)]);
        expect(selection.toString()).toBe("OUR FIRST RELEASE");
      });

      it("keeps the whitespace the page puts around the text out of a selection, so typing over it keeps the text apart from the tag", () => {
        click(line);
        const lineText = textIn(line);
        document
          .getSelection()
          ?.setBaseAndExtent(lineText, "\n  OUR".length, lineText, lineText.length);

        document.dispatchEvent(new Event("selectionchange"));

        expect(document.getSelection()?.toString()).toBe(" FIRST RELEASE");
      });

      it("brings a caret put beside the elements of the line back to the end of its value", () => {
        click(line);
        document.getSelection()?.collapse(line, 2);

        document.dispatchEvent(new Event("selectionchange"));

        const selection = document.getSelection() as Selection;
        expect([selection.focusNode, selection.focusOffset]).toEqual([
          textIn(line),
          "\n  OUR FIRST RELEASE".length,
        ]);
      });

      it.each([
        ["start", 0, "\n  ".length],
        ["end", "\n  OUR FIRST RELEASE ".length, "\n  OUR FIRST RELEASE".length],
      ])(
        "brings a caret put into the whitespace the page puts at the %s of the line to the edge of its value",
        (_, offset, edge) => {
          click(line);
          document.getSelection()?.collapse(textIn(line), offset);

          document.dispatchEvent(new Event("selectionchange"));

          const selection = document.getSelection() as Selection;
          expect([selection.focusNode, selection.focusOffset]).toEqual([textIn(line), edge]);
        }
      );
    });

    it("keeps the lines of the text as the page broke them until the editor types", () => {
      click(heading);

      expect(heading.getAttribute("contenteditable")).toBe("true");

      heading.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a" }));

      expect(heading.getAttribute("contenteditable")).toBe("plaintext-only");
    });

    it("breaks a long word as the page did while the text is edited, and leaves no style behind", () => {
      const pageStyle = document.createElement("style");
      pageStyle.textContent = "h1{overflow-wrap:normal;line-break:auto}";
      document.head.append(pageStyle);

      click(heading);

      expect(heading.style.getPropertyValue("overflow-wrap")).toBe("normal");
      expect(heading.style.getPropertyValue("line-break")).toBe("auto");

      press(heading, "Enter");

      expect(heading.hasAttribute("style")).toBe(false);
      pageStyle.remove();
    });

    it("types the first text itself when no key came before it, so the caret follows the text", () => {
      const execCommand = vi.fn();
      Object.assign(document, { execCommand });
      click(heading);

      const input = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        data: "a",
        inputType: "insertText",
      });
      heading.dispatchEvent(input);

      expect(heading.getAttribute("contenteditable")).toBe("plaintext-only");
      expect(input.defaultPrevented).toBe(true);
      expect(execCommand).toHaveBeenCalledWith("insertText", false, "a");
      Reflect.deleteProperty(document, "execCommand");
    });

    it.each(["beforeinput", "paste", "cut", "drop", "compositionstart"])(
      "takes plain text only from the first %s on",
      (name) => {
        click(heading);

        heading.dispatchEvent(new Event(name, { bubbles: true }));

        expect(heading.getAttribute("contenteditable")).toBe("plaintext-only");
      }
    );

    it("leaves the text as the page had it when the edit ends before the editor types", () => {
      click(heading);
      heading.blur();
      heading.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a" }));

      expect(heading.hasAttribute("contenteditable")).toBe(false);
    });

    it("draws one frame around the edited text and removes it when the edit ends", () => {
      click(heading);

      expect(document.querySelectorAll("[data-ve-editing-frame]")).toHaveLength(1);

      press(heading, "Enter");

      expect(document.querySelectorAll("[data-ve-editing-frame]")).toHaveLength(0);
    });

    it("sends the text the edit began from with every save of it", async () => {
      click(heading);
      type(heading, "Hello w");
      await pause();
      type(heading, "Hello world");
      await pause();

      expect(sentToEndpoint().map(({ base }) => base)).toEqual(["Hello", "Hello w"]);
    });

    it("saves what the editor typed once the typing pauses", async () => {
      click(heading);
      type(heading, "Hello w");
      type(heading, "Hello world");

      await pause();

      expect(sentToEndpoint()).toEqual([
        { ...PAGE, base: "Hello", key: "title", locale: "en", value: "Hello world" },
      ]);
      expect(heading.textContent).toBe("Hello world");
    });

    it("saves at once when the page is left before the pause ends", async () => {
      click(heading);
      type(heading, "Hello world");

      window.dispatchEvent(new Event("pagehide"));
      await flushMutations();

      expect(sentToEndpoint()).toHaveLength(1);
    });

    it("saves at once when the tab is hidden, and not when it is shown", async () => {
      const visibility = vi.spyOn(document, "visibilityState", "get");
      click(heading);
      type(heading, "Hello world");

      visibility.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
      await flushMutations();
      expect(sentToEndpoint()).toHaveLength(0);

      visibility.mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      await flushMutations();
      visibility.mockRestore();

      expect(sentToEndpoint()).toHaveLength(1);
    });

    it("stops watching the page being left when the overlay stops", async () => {
      overlay.dispose();
      const removed = vi.spyOn(window, "removeEventListener");
      start();

      overlay.dispose();

      expect(removed.mock.calls.map(([name]) => name)).toContain("pagehide");
      removed.mockRestore();
      start();
    });

    it("ends the edit and saves at once on Enter", async () => {
      click(heading);
      type(heading, "Hello world");

      const enter = press(heading, "Enter");
      await flushMutations();

      expect(enter.defaultPrevented).toBe(true);
      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(heading.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
      expect(heading.hasAttribute("spellcheck")).toBe(false);
      expect(sentToEndpoint()).toHaveLength(1);
    });

    describe("line breaks", () => {
      const LINES = "One\r\nTwo\u2028Three\vFour";
      let execCommand: Mock;
      let summary: HTMLElement;

      beforeEach(() => {
        execCommand = vi.fn();
        Object.assign(document, { execCommand });
        summary = render(stega("Lines", "summary", { multiline: true }));
        overlay.dispose();
        start();
      });

      afterEach(() => Reflect.deleteProperty(document, "execCommand"));

      it("keep the caret where the editor typed when the page renders the typed lines again", async () => {
        click(summary);
        const edited = textIn(summary);
        edited.data = "es";
        edited.before("Lin", "\n");
        document.getSelection()?.collapse(edited, 0);
        summary.dispatchEvent(new Event("input", { bubbles: true }));

        summary.textContent = stega("Lin\nes", "summary", { multiline: true });
        await flushMutations();

        const selection = document.getSelection() as Selection;
        expect(Array.from(summary.childNodes)).toEqual([edited]);
        expect(edited.data).toBe("Lin\nes");
        expect([selection.focusNode, selection.focusOffset]).toEqual([edited, "Lin\n".length]);
      });

      it("are left to the page on Shift and Enter in a field of several lines", () => {
        click(summary);

        const enter = press(summary, "Enter", { shiftKey: true });

        expect(enter.defaultPrevented).toBe(false);
        expect(summary.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      });

      it("end the edit on Shift and Enter in a field of one line, as Enter does", () => {
        click(heading);

        const enter = press(heading, "Enter", { shiftKey: true });

        expect(enter.defaultPrevented).toBe(true);
        expect(heading.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
      });

      it("of a pasted text become spaces in a field of one line", () => {
        click(heading);

        const pasted = paste(heading, LINES);

        expect(pasted.defaultPrevented).toBe(true);
        expect(execCommand).toHaveBeenCalledWith("insertText", false, "One Two Three Four");
      });

      it("of a pasted text are kept in a field of several lines", () => {
        click(summary);

        const pasted = paste(summary, LINES);

        expect(pasted.defaultPrevented).toBe(false);
        expect(execCommand).not.toHaveBeenCalled();
      });

      it("of text that arrives without a key become spaces in a field of one line", () => {
        click(heading);

        const typed = inputBefore(heading, { data: "a\nb", inputType: "insertText" });

        expect(typed.defaultPrevented).toBe(true);
        expect(execCommand).toHaveBeenCalledWith("insertText", false, "a b");
      });

      it.each(["insertLineBreak", "insertParagraph"])(
        "are never inserted by %s in a field of one line",
        (inputType) => {
          click(heading);
          inputBefore(heading, { data: "x", inputType: "insertText" });

          expect(inputBefore(heading, { inputType }).defaultPrevented).toBe(true);
        }
      );

      it.each(["insertLineBreak", "insertParagraph"])(
        "are left to the page on %s in a field of several lines",
        (inputType) => {
          click(summary);
          inputBefore(summary, { data: "x", inputType: "insertText" });

          expect(inputBefore(summary, { inputType }).defaultPrevented).toBe(false);
        }
      );
    });

    describe("a gesture that starts in the text being edited", () => {
      const GESTURES = ["pointerdown", "mousedown", "touchstart", "dragstart"];
      let heard: string[];

      const gesturesFrom = (element: Element) =>
        GESTURES.map(
          (name) =>
            element.dispatchEvent(new Event(name, { bubbles: true, cancelable: true })) && name
        );

      beforeEach(() => {
        heard = [];
        for (const name of GESTURES) main.addEventListener(name, () => heard.push(name));
      });

      it("reaches the page above it before the edit and after it, and not while it lasts", async () => {
        gesturesFrom(heading);
        expect(heard).toEqual(GESTURES);

        click(heading);
        heard = [];
        const results = gesturesFrom(heading);
        expect(heard).toEqual([]);
        expect(results).toEqual(GESTURES);

        heading.dispatchEvent(new FocusEvent("blur"));
        await flushMutations();
        gesturesFrom(heading);
        expect(heard).toEqual(GESTURES);
      });

      it("is not cancelled, and the editor of the page still hears it", () => {
        click(heading);
        const onTheText = vi.fn();
        heading.addEventListener("pointerdown", onTheText);

        heading.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));

        expect(onTheText).toHaveBeenCalledTimes(1);
        document.getSelection()?.collapse(textIn(heading), 2);
        expect(document.getSelection()?.anchorOffset).toBe(2);
      });

      it("leaves a press outside the text to the page, and the press ends the edit", async () => {
        click(heading);
        heard = [];

        main.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        heading.dispatchEvent(new FocusEvent("blur"));
        await flushMutations();

        expect(heard).toEqual(["pointerdown"]);
        expect(heading.hasAttribute("contenteditable")).toBe(false);
      });
    });

    it("ends the edit when the text loses the focus", async () => {
      click(heading);
      type(heading, "Hello world");

      heading.dispatchEvent(new FocusEvent("blur"));
      await flushMutations();

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(sentToEndpoint()).toHaveLength(1);
    });

    it("shows the text the edit began with on Escape and sends nothing when nothing was sent yet", async () => {
      click(heading);
      type(heading, "Changed");

      press(heading, "Escape");
      await pause();

      expect(heading.textContent).toBe("Hello");
      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(sentToEndpoint()).toEqual([]);
    });

    it("sends the text the edit began with on Escape once a typed text was sent", async () => {
      click(heading);
      type(heading, "Changed");
      await pause();
      type(heading, "Changed again");

      press(heading, "Escape");
      await pause();

      expect(heading.textContent).toBe("Hello");
      expect(sentToEndpoint().map(({ value }) => value)).toEqual(["Changed", "Hello"]);
    });

    it("says why the endpoint refused the edit", async () => {
      fetchEndpoint.mockImplementationOnce(() =>
        Promise.resolve({
          json: () => Promise.resolve({ reason: "locked", saved: false }),
          ok: false,
        } as Response)
      );
      click(heading);
      type(heading, "Changed");

      await pause();

      expect(statusLabel()).toBe("Locked by another editor");
    });

    it("sends nothing on Escape when the editor typed nothing", async () => {
      click(heading);

      press(heading, "Escape");
      await pause();

      expect(sentToEndpoint()).toEqual([]);
    });

    it("keeps a click inside the text it edits to the browser", () => {
      click(heading);

      const second = click(heading, { detail: 2 });

      expect(second.defaultPrevented).toBe(true);
      expect(heading.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      expect(open).not.toHaveBeenCalled();
    });

    it("ends one edit when the editor clicks another text", async () => {
      const lead = render(stega("Lead", "lead"));
      await flushMutations();
      click(heading);
      type(heading, "Hello world");

      click(lead);
      await flushMutations();

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(lead.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      expect(sentToEndpoint()).toEqual([expect.objectContaining({ key: "title" })]);
    });

    it("edits the label of a link without following it", () => {
      const link = document.createElement("a");
      link.href = "#pricing";
      link.textContent = stega("Pricing", "cta");
      main.append(link);
      overlay.dispose();
      start();

      const event = click(link);

      expect(event.defaultPrevented).toBe(true);
      expect(link.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
    });

    it("says how the save went", async () => {
      click(heading);
      type(heading, "Hello world");
      expect(statusLabel()).toBe("Unsaved changes");

      await pause();

      expect(statusLabel()).toBe("Saved");
    });

    it("leaves Enter to the input method while it composes a character", () => {
      click(heading);

      const enter = press(heading, "Enter", { isComposing: true });

      expect(enter.defaultPrevented).toBe(false);
      expect(heading.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
    });

    it("ends the edit when the page renders the text of another field into the edited element, as a list does that reuses its elements after its rows moved", async () => {
      click(heading);
      type(heading, "Hello world");

      (heading.firstChild as Text).data = stega("Lead", "lead");
      await flushMutations();

      expect(heading.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
      expect(heading.textContent).toBe("Lead");

      await pause();
      expect(sentToEndpoint()).toEqual([
        expect.objectContaining({ key: "title", value: "Hello world" }),
      ]);

      click(heading);
      type(heading, "Lead!");
      await pause();
      expect(sentToEndpoint().at(-1)).toMatchObject({ base: "Lead", key: "lead", value: "Lead!" });
    });

    it("ends the edit of a text the page removed", async () => {
      click(heading);
      type(heading, "Hello world");

      heading.remove();
      await flushMutations();
      await pause();

      expect(sentToEndpoint()).toEqual([expect.objectContaining({ value: "Hello world" })]);
      const lead = render(stega("Lead", "lead"));
      await flushMutations();
      click(lead);
      expect(lead.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
    });

    it("goes on with the edit in the element the page rendered in place of the edited one, as after a move of its row", async () => {
      click(heading);

      heading.remove();
      const rendered = render(stega("Hello"), "h1");
      await flushMutations();

      expect(rendered.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      expect(rendered.getAttribute("contenteditable")).not.toBeNull();

      type(rendered, "Hello!");
      press(rendered, "Enter");
      await flushMutations();

      expect(sentToEndpoint().at(-1)).toMatchObject({ value: "Hello!" });
    });

    it("goes on with what the editor had typed, not with the older text the page rendered again", async () => {
      click(heading);
      type(heading, "Hello world");

      heading.remove();
      const rendered = render(stega("Hello"), "h1");
      await flushMutations();

      expect(rendered.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      expect(rendered.textContent).toBe("Hello world");

      press(rendered, "Enter");
      await flushMutations();
      await pause();

      expect(sentToEndpoint().at(-1)).toMatchObject({ value: "Hello world" });
    });

    it("does not go on with the edit once the editor began to edit another text", async () => {
      const lead = render(stega("Lead", "lead"));
      await flushMutations();
      click(heading);

      heading.remove();
      await flushMutations();
      click(lead);
      const rendered = render(stega("Hello"), "h1");
      await flushMutations();

      expect(lead.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
      expect(rendered.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
    });

    it("does not go on with the edit once the focus is in another control of the page", async () => {
      const search = document.createElement("input");
      main.append(search);
      click(heading);

      heading.remove();
      await flushMutations();
      search.focus();
      const rendered = render(stega("Hello"), "h1");
      await flushMutations();

      expect(rendered.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
      expect(document.activeElement).toBe(search);
    });

    it("begins the edit of a text clicked the moment the page rendered it, before the overlay knew its element", async () => {
      heading.remove();
      const rendered = render(stega("Hello"), "h1");

      click(rendered);
      expect(rendered.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
      await vi.advanceTimersByTimeAsync(TARGET_REGISTERED_WITHIN_MS);

      expect(rendered.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);
    });

    it("waits no longer for a clicked text to be registered once the overlay is gone", async () => {
      heading.remove();
      const rendered = render(stega("Hello"), "h1");

      click(rendered);
      overlay.dispose();
      await flushMutations();

      expect(vi.getTimerCount()).toBe(0);
    });

    it("begins nothing later for a click on what shows no field", async () => {
      const plain = render("No field here");

      click(plain);
      await vi.advanceTimersByTimeAsync(TARGET_REGISTERED_WITHIN_MS);

      expect(document.querySelector(`[${DATA_VE_EDITING_ATTR}]`)).toBeNull();
    });

    it("begins nothing later for a click on a link or a button beside a field, though a field is registered under the pointer by then", async () => {
      const button = document.createElement("button");
      button.textContent = "Menu";
      main.append(button);
      await flushMutations();

      click(button);
      const covering = render(stega("Lead", "lead"));
      covering.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
      await vi.advanceTimersByTimeAsync(TARGET_REGISTERED_WITHIN_MS);

      expect(document.querySelector(`[${DATA_VE_EDITING_ATTR}]`)).toBeNull();
    });

    it("goes on once only, and not with an element that comes too late or shows another field", async () => {
      click(heading);
      heading.remove();
      const lead = render(stega("Lead", "lead"));
      await flushMutations();
      expect(lead.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);

      const first = render(stega("Hello"), "h1");
      await flushMutations();
      expect(first.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(true);

      first.remove();
      await flushMutations();
      vi.setSystemTime(Date.now() + EDIT_RESUMED_WITHIN_MS + 1);
      const late = render(stega("Hello"), "h1");
      await flushMutations();

      expect(late.hasAttribute(DATA_VE_EDITING_ATTR)).toBe(false);
    });

    it("says when the save failed", async () => {
      fetchEndpoint.mockImplementationOnce(() => Promise.resolve({ ok: false } as Response));
      click(heading);
      type(heading, "Hello world");

      await pause();

      expect(statusLabel()).toBe("Not saved");
    });

    it("opens the form for text that shares its element with other text", async () => {
      const mixed = document.createElement("p");
      mixed.append("Intro: ", stega("Body", "body"));
      main.append(mixed);
      await flushMutations();

      click(mixed);

      expect(mixed.hasAttribute("contenteditable")).toBe(false);
      expect(open).toHaveBeenCalledTimes(1);
    });

    it("opens the form for text of every locale at once", async () => {
      const localized = render(markedText("Hallo", { ...PAGE, locale: "de", path: "title" }));
      await flushMutations();

      click(localized);

      expect(localized.hasAttribute("contenteditable")).toBe(false);
      expect(open).toHaveBeenCalledTimes(1);
    });

    it("opens the form for a text node of a rich text", async () => {
      const wrapper = document.createElement("div");
      wrapper.dataset.vePath = "content";
      wrapper.dataset.veCollection = "page";
      wrapper.dataset.veDocId = "1";
      const paragraph = document.createElement("p");
      paragraph.textContent = markedTextNode("Rich", "0.0", "abc123");
      wrapper.append(paragraph);
      main.append(wrapper);
      await flushMutations();

      click(paragraph);

      expect(paragraph.hasAttribute("contenteditable")).toBe(false);
      expect(open).toHaveBeenCalledTimes(1);
    });

    it("ends the edit when the editor turns editing on the page off", async () => {
      click(heading);
      type(heading, "Hello world");

      ctx = { ...ctx, inlineEditing: false };
      overlay.applyMode();
      await flushMutations();

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(sentToEndpoint()).toHaveLength(1);
    });

    it("restores the page when the overlay stops in the middle of an edit", () => {
      click(heading);
      type(heading, "Hello world");

      overlay.dispose();

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)).toBeNull();
      start();
    });
  });

  describe("while editing on the page is off", () => {
    it("opens the field in the admin, as before", () => {
      start({ inlineEditing: false });

      click(heading);

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(open).toHaveBeenCalledTimes(1);
    });
  });

  describe("on a page a window of the admin opened", () => {
    const postToOpener = vi.fn();

    beforeEach(() => {
      postToOpener.mockClear();
      stubOpenerWindow({ closed: false, postMessage: postToOpener });
      start();
    });

    it("saves through the endpoint while the admin told it nothing of a form", async () => {
      click(heading);
      type(heading, "Hello world");
      await pause();

      expect(sentToEndpoint()).toEqual([
        { ...PAGE, base: "Hello", key: "title", locale: "en", value: "Hello world" },
      ]);
      expect(messagesOfType(postToOpener, VE_FIELD_EDIT_TYPE)).toEqual([]);
    });

    it("posts to the form once the admin sent the values of one", async () => {
      postFromAdmin(
        {
          ...PAGE,
          fields: [{ key: "title", saved: "Hello", value: "Hello" }],
          locale: "en",
          type: VE_FIELD_SNAPSHOT_TYPE,
        },
        { source: window.opener }
      );
      await flushMutations();

      click(heading);
      type(heading, "Hello world");
      await pause();

      expect(sentToEndpoint()).toEqual([]);
      expect(messagesOfType(postToOpener, VE_FIELD_EDIT_TYPE)).toHaveLength(1);
    });

    it("keeps saving an edit through the endpoint when the admin sends the values of a form while it runs", async () => {
      click(heading);
      type(heading, "Hello");

      postFromAdmin(
        {
          ...PAGE,
          fields: [{ key: "title", saved: "Hello", value: "Hello" }],
          locale: "en",
          type: VE_FIELD_SNAPSHOT_TYPE,
        },
        { source: window.opener }
      );
      type(heading, "Hello world");
      await pause();

      expect(sentToEndpoint()).toEqual([
        { ...PAGE, base: "Hello", key: "title", locale: "en", value: "Hello world" },
      ]);
      expect(messagesOfType(postToOpener, VE_FIELD_EDIT_TYPE)).toEqual([]);
    });

    it("saves an edit begun in the form through the endpoint once the window of the admin is closed", async () => {
      const opener = { closed: false, postMessage: postToOpener };
      stubOpenerWindow(opener);
      postFromAdmin(
        {
          ...PAGE,
          fields: [{ key: "title", saved: "Hello", value: "Hello" }],
          locale: "en",
          type: VE_FIELD_SNAPSHOT_TYPE,
        },
        { source: opener }
      );
      await flushMutations();
      click(heading);

      opener.closed = true;
      type(heading, "Hello world");
      await pause();

      expect(messagesOfType(postToOpener, VE_FIELD_EDIT_TYPE)).toEqual([]);
      expect(sentToEndpoint()).toMatchObject([{ key: "title", value: "Hello world" }]);
    });
  });

  describe("on a page next to the admin", () => {
    const postToAdmin = vi.fn();

    const snapshot = (value: string) => ({
      ...PAGE,
      fields: [{ key: "title", saved: value, value }],
      locale: "en",
      type: VE_FIELD_SNAPSHOT_TYPE,
    });

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      start();
    });

    it("opens the form for a field the admin holds no form of", () => {
      click(heading);

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toHaveLength(1);
    });

    it("leaves the form where it is when an edit begins, so the frame of the page never moves", () => {
      postFromAdmin(snapshot("Hello"));

      click(heading);

      expect(heading.getAttribute("contenteditable")).toBe("true");
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([]);
    });

    it("posts what the editor typed to the form of the admin", async () => {
      postFromAdmin(snapshot("Hello"));
      click(heading);
      type(heading, "Hello world");

      await pause();

      expect(messagesOfType(postToAdmin, VE_FIELD_EDIT_TYPE)).toEqual([
        { ...PAGE, key: "title", locale: "en", type: VE_FIELD_EDIT_TYPE, value: "Hello world" },
      ]);
      expect(sentToEndpoint()).toEqual([]);
    });

    it("keeps the typed text when the form answers with an older value", async () => {
      postFromAdmin(snapshot("Hello"));
      click(heading);
      type(heading, "Hello world");

      postFromAdmin({
        ...PAGE,
        locale: "en",
        patches: [{ key: "title", value: "Hello wor" }],
        type: "ve:field-patch",
      });
      await flushMutations();

      expect(heading.textContent).toBe("Hello world");
    });

    it("follows the form again once the edit ended", async () => {
      postFromAdmin(snapshot("Hello"));
      click(heading);
      type(heading, "Hello world");
      await flushMutations();
      press(heading, "Enter");
      postFromAdmin({
        ...PAGE,
        locale: "en",
        patches: [{ key: "title", value: "Hello world" }],
        type: "ve:field-patch",
      });
      await flushMutations();

      postFromAdmin({
        ...PAGE,
        locale: "en",
        patches: [{ key: "title", value: "Typed in the form" }],
        type: "ve:field-patch",
      });
      await flushMutations();

      expect(heading.textContent).toBe("Typed in the form");
    });

    it("says the edit is not saved when the form did not take it", async () => {
      postFromAdmin(snapshot("Hello"));
      click(heading);
      type(heading, "Hello world");
      await pause();

      postFromAdmin({ ...PAGE, key: "title", locale: "en", type: "ve:field-edit-refused" });

      expect(statusLabel()).toBe("Not saved");
    });

    it("says why the form did not take the edit, as the endpoint says it", async () => {
      postFromAdmin(snapshot("Hello"));
      click(heading);
      type(heading, "Hello world");
      await pause();

      postFromAdmin({
        ...PAGE,
        key: "title",
        locale: "en",
        reason: "not-editable",
        type: "ve:field-edit-refused",
      });

      expect(statusLabel()).toBe("This field cannot be edited here");
    });

    it("says the edit is saved when the admin saved the document", async () => {
      postFromAdmin(snapshot("Hello"));
      click(heading);
      type(heading, "Hello world");
      await pause();
      expect(statusLabel()).toBe("In the admin form, not saved yet");

      postFromAdmin({ ...PAGE, locale: "en", type: VE_DOCUMENT_SAVED_TYPE });

      expect(statusLabel()).toBe("Saved");
    });
  });

  describe("on a page next to the admin, an edit that ends with the text it began with", () => {
    const postToAdmin = vi.fn();

    const typeAndTakeBack = async () => {
      postFromAdmin({
        ...PAGE,
        fields: [{ key: "title", saved: "Hello", value: "Hello" }],
        locale: "en",
        type: VE_FIELD_SNAPSHOT_TYPE,
      });
      click(heading);
      type(heading, "HelloZ");
      await pause();
      type(heading, "Hello");
      await flushMutations();
    };

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      start();
    });

    it("says it is saved once the editor clicked elsewhere", async () => {
      const elsewhere = render("Elsewhere");
      await typeAndTakeBack();

      elsewhere.tabIndex = 0;
      elsewhere.focus();
      document.getSelection()?.collapse(elsewhere.firstChild, 2);
      await flushMutations();

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(statusLabel()).toBe("Saved");
    });

    it("says it is saved once the text lost the focus", async () => {
      await typeAndTakeBack();

      heading.dispatchEvent(new FocusEvent("blur"));
      await flushMutations();

      expect(heading.hasAttribute("contenteditable")).toBe(false);
      expect(statusLabel()).toBe("Saved");
    });

    it("says it is in the admin form once it ended with another text", async () => {
      await typeAndTakeBack();
      type(heading, "Hello world");
      await flushMutations();

      heading.dispatchEvent(new FocusEvent("blur"));
      await flushMutations();

      expect(statusLabel()).toBe("In the admin form, not saved yet");
    });
  });

  describe("the documents the page shows", () => {
    const documentRequests = () =>
      fetchEndpoint.mock.calls
        .filter(([url]) => String(url).endsWith(VE_DOCUMENTS_PATH))
        .map(([, init]) => JSON.parse((init as RequestInit).body as string));

    it("are asked about once editing on the page turns on, also when it was off as the page loaded", async () => {
      start({ inlineEditing: false });
      await flushMutations();
      expect(documentRequests()).toEqual([]);

      ctx.inlineEditing = true;
      overlay.applyMode();
      await flushMutations();

      expect(documentRequests()).toEqual([{ documents: [PAGE], locale: "en" }]);
    });
  });

  describe("on a page next to an admin that told which forms are open", () => {
    const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
    const CATEGORY = { collectionSlug: "categories", docId: "7", kind: "collection" } as const;

    const postToAdmin = vi.fn();

    type Request = { type: string; path?: string; body?: unknown; requestId?: string };

    const requestsFor = (path: string) =>
      messagesOfType(postToAdmin, VE_ENDPOINT_REQUEST_TYPE).filter(
        (request) => (request as Request).path === path
      ) as Request[];

    const answer = (request: Request | undefined, answered: unknown, ok = true) =>
      postFromAdmin({
        answer: answered,
        ok,
        requestId: request?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      });

    let headerLabel: HTMLElement;
    let categoryName: HTMLElement;

    beforeEach(async () => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      headerLabel = render(stega("Docs", "label", HEADER), "a");
      categoryName = render(stega("News", "name", CATEGORY), "span");
      start({ otherDocuments: "inline" });
      await flushMutations();
      postFromAdmin({
        open: [PAGE],
        takesEdits: { ...PAGE, locale: "en" },
        type: VE_OPEN_FORMS_TYPE,
      });
      await flushMutations();
      answer(requestsFor(VE_DOCUMENTS_PATH)[0], {
        documents: [
          { ...HEADER, inline: "inline", label: "Header" },
          { ...CATEGORY, inline: "admin", label: "Category", reason: "no-drafts" },
        ],
      });
      await flushMutations();
    });

    it("asks the admin which of the documents of the page are edited here", () => {
      expect(requestsFor(VE_DOCUMENTS_PATH)).toEqual([
        expect.objectContaining({
          body: { documents: expect.arrayContaining([PAGE, HEADER, CATEGORY]), locale: "en" },
        }),
      ]);
    });

    it("edits a text of a document no form takes and saves it through the endpoint the admin calls", async () => {
      click(headerLabel);
      typeInto(headerLabel, "Guides");
      await pause();

      expect(headerLabel.getAttribute("contenteditable")).toBe("true");
      expect(messagesOfType(postToAdmin, VE_FIELD_EDIT_TYPE)).toEqual([]);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([]);
      expect(requestsFor(VE_FIELD_EDIT_PATH)).toEqual([
        expect.objectContaining({
          body: { ...HEADER, base: "Docs", key: "label", locale: "en", value: "Guides" },
        }),
      ]);
      expect(sentToEndpoint()).toEqual([]);

      answer(requestsFor(VE_FIELD_EDIT_PATH)[0], { saved: true });
      await flushMutations();

      expect(statusLabel()).toBe("Saved as a draft of Header");
      const openLink = document
        .querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)
        ?.shadowRoot?.querySelector("a");
      openLink?.click();
      expect(openLink?.hidden).toBe(false);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([
        expect.objectContaining({ ...HEADER, path: "" }),
      ]);
    });

    describe("when the overlay is disposed while a save of another document waits", () => {
      const editHeaderAndDispose = () => {
        click(headerLabel);
        typeInto(headerLabel, "Guides");
        overlay.dispose();
        overlay = { applyMode: () => undefined, dispose: () => undefined };
      };

      it("still hears the answer of the admin and tells it which document was written", async () => {
        editHeaderAndDispose();
        await flushMutations();
        const [request] = requestsFor(VE_FIELD_EDIT_PATH);
        expect(request?.body).toMatchObject({ ...HEADER, value: "Guides" });

        answer(request, { saved: true });
        await flushMutations();

        expect(messagesOfType(postToAdmin, VE_DOCUMENT_WRITTEN_TYPE)).toEqual([
          { ...HEADER, locale: "en", type: VE_DOCUMENT_WRITTEN_TYPE },
        ]);
      });

      it("stops waiting for the admin once the time limit passed", async () => {
        editHeaderAndDispose();
        await flushMutations();

        await vi.advanceTimersByTimeAsync(SAVES_ON_DISPOSE_TIME_LIMIT_MS);

        expect(vi.getTimerCount()).toBe(0);
      });
    });

    it("names the document of a target the open form does not hold on its badge", () => {
      const owner = () => document.querySelector(`[${DATA_VE_OWNER_ATTR}]`);

      headerLabel.dispatchEvent(new MouseEvent("mouseenter"));
      expect(owner()?.textContent).toBe("Header");

      heading.dispatchEvent(new MouseEvent("mouseenter"));
      expect((owner() as HTMLElement | null)?.style.display).toBe("none");
    });

    it("opens a field the page marked with visualEditingField in the admin, by the key of its row", async () => {
      const style = document.createElement("div");
      style.textContent = "Primary";
      applyVisualEditingField(style, { collection: "header", id: 3 }, "nav.1.style", {
        key: "nav.r2.style",
      });
      main.append(style);
      await flushMutations();

      click(style);

      expect(style.hasAttribute("contenteditable")).toBe(false);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([]);
      expect(open).toHaveBeenCalledWith(`${ADMIN_ORIGIN}/admin/edit`, "_blank");
    });

    it("saves a text of another document without the white space its template puts around it", async () => {
      const indented = render(
        `\n                    ${stega("Blog", "title", HEADER)}\n                  `,
        "a"
      );
      await flushMutations();

      click(indented);
      type(indented, "\n                    Blog posts\n                  ");
      await pause();

      expect(requestsFor(VE_FIELD_EDIT_PATH).map(({ body }) => body)).toEqual([
        { ...HEADER, base: "Blog", key: "title", locale: "en", value: "Blog posts" },
      ]);
    });

    it("opens a document without drafts in the admin", () => {
      click(categoryName);

      expect(categoryName.hasAttribute("contenteditable")).toBe(false);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([]);
      expect(open).toHaveBeenCalledWith(`${ADMIN_ORIGIN}/admin/edit`, "_blank");
    });

    it("opens a document a drawer of the admin holds in the admin", async () => {
      postFromAdmin({
        open: [PAGE, HEADER],
        takesEdits: { ...PAGE, locale: "en" },
        type: VE_OPEN_FORMS_TYPE,
      });
      await flushMutations();

      click(headerLabel);

      expect(headerLabel.hasAttribute("contenteditable")).toBe(false);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toEqual([
        expect.objectContaining({ ...HEADER, path: "label" }),
      ]);
    });

    it("opens every other document in the admin by default", () => {
      ctx.otherDocuments = undefined;

      click(headerLabel);

      expect(headerLabel.hasAttribute("contenteditable")).toBe(false);
      expect(messagesOfType(postToAdmin, VE_MESSAGE_TYPE)).toHaveLength(0);
      expect(open).toHaveBeenCalledTimes(1);
    });
  });

  describe("in the pop-up window of Live Preview, which the admin opened", () => {
    const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
    const postToOpener = vi.fn();

    type Request = { type: string; path?: string; body?: unknown; requestId?: string };

    const fromOpener = (data: unknown) => postFromAdmin(data, { source: window.opener });

    const requestsFor = (path: string) =>
      messagesOfType(postToOpener, VE_ENDPOINT_REQUEST_TYPE).filter(
        (request) => (request as Request).path === path
      ) as Request[];

    const documentFetches = () =>
      fetchEndpoint.mock.calls.filter(([url]) => String(url).endsWith(VE_DOCUMENTS_PATH));

    let headerLabel: HTMLElement;

    beforeEach(async () => {
      postToOpener.mockClear();
      stubOpenerWindow({ closed: false, postMessage: postToOpener });
      headerLabel = render(stega("Docs", "label", HEADER), "a");
      start();
      await flushMutations();
    });

    it("asks the admin which forms are open, as it says no hello as a frame does", () => {
      expect(messagesOfType(postToOpener, VE_OPEN_FORMS_REQUEST_TYPE)).toHaveLength(1);
    });

    it("asks about the documents it shows through the admin once the admin told its forms, never the API of a site it may not reach", async () => {
      expect(documentFetches()).toEqual([]);

      fromOpener({ open: [PAGE], takesEdits: { ...PAGE, locale: "en" }, type: VE_OPEN_FORMS_TYPE });
      await flushMutations();
      fromOpener({
        answer: { documents: [{ ...HEADER, inline: "inline", label: "Header" }] },
        ok: true,
        requestId: requestsFor(VE_DOCUMENTS_PATH)[0]?.requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      });
      await flushMutations();
      headerLabel.dispatchEvent(new MouseEvent("mouseenter"));

      expect(documentFetches()).toEqual([]);
      expect(requestsFor(VE_DOCUMENTS_PATH)).toHaveLength(1);
      expect(document.querySelector(`[${DATA_VE_OWNER_ATTR}]`)?.textContent).toBe("Header");
    });

    it("asks the API of Payload itself when the window that opened it never tells of a form, as the tab of the Preview button", async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_ANSWER_GRACE_MS);

      expect(documentFetches()).toHaveLength(1);
    });

    it("asks the API of Payload itself once the time for the admin is over, also when the clock says a moment less", async () => {
      const startedAt = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(startedAt);

      await vi.advanceTimersByTimeAsync(ADMIN_ANSWER_GRACE_MS);
      clock.mockRestore();

      expect(documentFetches()).toHaveLength(1);
    });
  });

  describe("a text alone in its element that the template indents, edited twice in a row", () => {
    const editTwice = async (paragraph: HTMLElement) => {
      click(paragraph);
      type(paragraph, indentedText("Hello!"));
      await flushMutations();
      press(paragraph, "Enter");
      await flushMutations();
      click(paragraph);
      type(paragraph, indentedText("Hello!!"));
      await flushMutations();
      press(paragraph, "Enter");
      await pause();
    };

    it("saves each value without the indentation through the endpoint", async () => {
      const paragraph = render(indentedText(stega("Hello", "lead")));
      start();
      await flushMutations();

      await editTwice(paragraph);

      expect(sentToEndpoint().map(({ value }) => value)).toEqual(["Hello!", "Hello!!"]);
    });

    it("writes each value without the indentation into the form", async () => {
      const postToAdmin = vi.fn();
      stubAdminWindow({ postMessage: postToAdmin });
      const paragraph = render(indentedText(stega("Hello", "lead")));
      start();
      await flushMutations();
      postFromAdmin({
        ...PAGE,
        fields: [{ key: "lead", saved: "Hello", value: "Hello" }],
        locale: "en",
        type: VE_FIELD_SNAPSHOT_TYPE,
      });

      await editTwice(paragraph);

      expect(
        messagesOfType(postToAdmin, VE_FIELD_EDIT_TYPE).map(
          (edit) => (edit as unknown as { value: string }).value
        )
      ).toEqual(["Hello!", "Hello!!"]);
    });
  });

  describe("the save status of an edit that ended with a click elsewhere", () => {
    it("shows by the text that was edited, not by the element clicked", async () => {
      start();
      const elsewhere = render("Elsewhere");
      vi.spyOn(heading, "getBoundingClientRect").mockReturnValue(new DOMRect(40, 100, 300, 30));
      vi.spyOn(elsewhere, "getBoundingClientRect").mockReturnValue(new DOMRect(900, 600, 100, 20));

      click(heading);
      type(heading, "Hello world");
      elsewhere.tabIndex = 0;
      elsewhere.focus();
      document.getSelection()?.collapse(elsewhere.firstChild, 2);
      await flushMutations();

      expect(statusLabel()).toBe("Saved");

      const status = document.querySelector<HTMLElement>(`[${DATA_VE_SAVE_STATUS_ATTR}]`);
      expect([status?.style.left, status?.style.top]).toEqual(["40px", "138px"]);
    });
  });

  describe("a deletion at the edge of a text alone in its element that the template indents", () => {
    let link: HTMLElement;

    beforeEach(async () => {
      link = render(indentedTo(stega("Headless CMS", "lead"), 20), "a");
      start();
      await flushMutations();
      click(link);
    });

    const caretAt = (offset: number) => document.getSelection()?.collapse(link.firstChild, offset);

    it("does nothing on Backspace at the start of the value", () => {
      caretAt(21);

      expect(press(link, "Backspace").defaultPrevented).toBe(true);
    });

    it("does nothing on Delete at the end of the value", () => {
      caretAt(21 + "Headless CMS".length);

      expect(press(link, "Delete").defaultPrevented).toBe(true);
    });

    it.each([
      ["Delete", "before", { caret: 3, edge: 21, inputType: "deleteContentForward" }],
      [
        "Backspace",
        "after",
        {
          caret: 21 + "Headless CMS".length + 1,
          edge: 21 + "Headless CMS".length,
          inputType: "deleteContentBackward",
        },
      ],
    ])(
      "lets %s with the caret in the whitespace of the template %s the value delete from the edge of the value",
      (key, _, { caret, edge, inputType }) => {
        caretAt(caret);

        const keyEvent = press(link, key);
        const inputEvent = inputBefore(link, { inputType });

        const selection = document.getSelection() as Selection;
        expect([keyEvent.defaultPrevented, inputEvent.defaultPrevented]).toEqual([false, false]);
        expect([selection.focusNode, selection.focusOffset]).toEqual([link.firstChild, edge]);
      }
    );

    it("leaves Backspace inside the value to the browser", () => {
      caretAt(23);

      expect(press(link, "Backspace").defaultPrevented).toBe(false);
    });

    it("narrows a selection of the whole element to the value", () => {
      document.getSelection()?.selectAllChildren(link);

      document.dispatchEvent(new Event("selectionchange"));

      expect(document.getSelection()?.toString()).toBe("Headless CMS");
    });

    it("types over the value alone when the selection takes the whitespace of the template too", () => {
      const replaced: string[] = [];
      Object.assign(document, {
        execCommand: vi.fn(() => {
          replaced.push(document.getSelection()?.toString() ?? "");
          return true;
        }),
      });
      const whole = document.createRange();
      whole.selectNodeContents(link.firstChild as Text);
      document.getSelection()?.removeAllRanges();
      document.getSelection()?.addRange(whole);
      const event = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        data: "  yo",
        inputType: "insertText",
      });
      Object.defineProperty(event, "getTargetRanges", { value: () => [whole] });

      link.dispatchEvent(event);
      Reflect.deleteProperty(document, "execCommand");

      expect(event.defaultPrevented).toBe(true);
      expect(replaced).toEqual(["Headless CMS"]);
    });

    it("saves the spaces the editor typed at the edges of the value", async () => {
      type(link, indentedTo("  yo ", 20));
      press(link, "Enter");
      await flushMutations();

      expect(sentToEndpoint().map(({ value }) => value)).toEqual(["  yo "]);
    });

    it("never saves the whitespace of the template once a deletion took part of it", async () => {
      type(link, indentedTo("HeXadless CMS", 19));
      press(link, "Enter");
      await flushMutations();

      expect(sentToEndpoint().map(({ value }) => value)).toEqual(["HeXadless CMS"]);
    });
  });

  describe("texts of fields in a link that shows other text too, such as an author card", () => {
    let card: HTMLAnchorElement;
    let name: HTMLElement;
    let role: HTMLElement;
    let badge: HTMLElement;
    let avatar: HTMLImageElement;

    beforeEach(async () => {
      card = document.createElement("a");
      card.href = "/team/anton";
      avatar = document.createElement("img");
      avatar.src = "/anton.jpg";
      name = document.createElement("span");
      name.textContent = stega("Anton Meleshkin", "name");
      role = document.createElement("span");
      role.textContent = stega("CTO", "role");
      badge = document.createElement("span");
      badge.textContent = "Expert";
      card.append(avatar, "\n  ", name, "\n  ", role, "\n  ", badge);
      main.append(card);
      start();
      await flushMutations();
    });

    it.each([
      ["name", () => name, "Anton M.", "name"],
      ["role", () => role, "CEO", "role"],
    ])(
      "edits the %s on its own, and the link does not navigate",
      async (_part, shown, typed, key) => {
        const event = click(shown());

        expect(event.defaultPrevented).toBe(true);
        expect(shown().getAttribute("contenteditable")).toBe("true");
        type(shown(), typed);
        press(shown(), "Enter");
        await flushMutations();

        expect(sentToEndpoint()).toEqual([expect.objectContaining({ key, value: typed })]);
        expect(card.contains(avatar)).toBe(true);
        expect(badge.textContent).toBe("Expert");
        expect(card.hasAttribute("contenteditable")).toBe(false);
      }
    );
  });
});
