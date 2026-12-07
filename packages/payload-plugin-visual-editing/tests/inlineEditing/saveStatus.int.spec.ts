import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SaveStatus } from "../../src/client/inlineEditing/saveStatus";

import {
  createSaveStatus,
  DATA_VE_SAVE_STATUS_ATTR,
  DISMISS_LABEL,
  NOTICE_SHOWN_MS,
  SHOWN_AFTER_HELD_MS,
  SAVED_DOCUMENT_SHOWN_MS,
  SAVED_SHOWN_MS,
} from "../../src/client/inlineEditing/saveStatus";

const host = () => document.querySelector<HTMLElement>(`[${DATA_VE_SAVE_STATUS_ATTR}]`);

const label = () => host()?.shadowRoot?.querySelector("span")?.textContent;

const retryButton = () => host()?.shadowRoot?.querySelector("button");

describe("the save status", () => {
  let saveStatus: SaveStatus;
  const onRetry = vi.fn();
  const onReload = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    onRetry.mockClear();
    onReload.mockClear();
    saveStatus = createSaveStatus(document, onRetry, onReload);
  });

  afterEach(() => {
    saveStatus.remove();
    vi.useRealTimers();
  });

  it("is not on the page until there is something to say", () => {
    expect(host()).toBeNull();
  });

  it.each([
    ["unsaved", "Unsaved changes"],
    ["in-form", "In the admin form, not saved yet"],
    ["saving", "Saving…"],
    ["saved", "Saved"],
    ["failed", "Not saved"],
  ] as const)("says %s in words", (status, words) => {
    saveStatus.show(status);

    expect(label()).toBe(words);
  });

  it.each([
    ["locked", "Locked by another editor"],
    ["no-drafts", "This content has no drafts"],
    ["not-editable", "This field cannot be edited here"],
    ["signed-out", "Sign in to the admin to edit"],
    ["unreadable", "Not saved"],
    ["failed", "Not saved"],
  ] as const)("says why a save was refused: %s", (refusal, words) => {
    saveStatus.show("failed", refusal);

    expect(label()).toBe(words);
    expect(retryButton()?.hidden).toBe(false);
  });

  it("asks to reload the page when the field was changed elsewhere, and does not try again", () => {
    saveStatus.show("failed", "changed");

    expect(label()).toBe("Changed elsewhere, reload the page");
    expect(retryButton()?.textContent).toBe("Reload");
    retryButton()?.click();

    expect(onReload).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("offers to try again once a failure of another kind follows", () => {
    saveStatus.show("failed", "changed");
    saveStatus.show("failed", "locked");

    retryButton()?.click();

    expect(retryButton()?.textContent).toBe("Retry");
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onReload).not.toHaveBeenCalled();
  });

  it("says a reason only for a save that failed", () => {
    saveStatus.show("unsaved", "locked");

    expect(label()).toBe("Unsaved changes");
  });

  it("leaves the page a moment after a save", () => {
    saveStatus.show("saved");

    vi.advanceTimersByTime(SAVED_SHOWN_MS);

    expect(host()).toBeNull();
  });

  it("stays when the editor types again before it left", () => {
    saveStatus.show("saved");
    saveStatus.show("unsaved");

    vi.advanceTimersByTime(SAVED_SHOWN_MS);

    expect(label()).toBe("Unsaved changes");
  });

  it("offers to try again only after a failure", () => {
    saveStatus.show("saving");
    expect(retryButton()?.hidden).toBe(true);

    saveStatus.show("failed");
    retryButton()?.click();

    expect(retryButton()?.hidden).toBe(false);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("keeps its markup and styles out of the page", () => {
    saveStatus.show("unsaved");

    expect(document.querySelector("style, button")).toBeNull();
  });

  describe("of a notice, such as an operation on a row", () => {
    const shownStatus = () =>
      host()?.shadowRoot?.querySelector('[role="status"]')?.getAttribute("data-status");

    it("says the notice in its own words, without a button", () => {
      saveStatus.notify({ label: "Moved" });

      expect(label()).toBe("Moved");
      expect(shownStatus()).toBe("notice");
      expect(retryButton()?.hidden).toBe(true);
    });

    it("offers the action of the notice and runs it, not a retry", () => {
      const undo = vi.fn();
      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });

      expect(retryButton()?.textContent).toBe("Undo");
      retryButton()?.click();

      expect(undo).toHaveBeenCalledOnce();
      expect(onRetry).not.toHaveBeenCalled();
    });

    it("offers its action once: a second press runs nothing", () => {
      const undo = vi.fn();
      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });

      retryButton()?.click();
      retryButton()?.click();

      expect(undo).toHaveBeenCalledOnce();
      expect(retryButton()?.hidden).toBe(true);
    });

    it("leaves the page after a while, and its action with it", () => {
      saveStatus.notify({ action: { label: "Undo", run: vi.fn() }, label: "Moved" });

      vi.advanceTimersByTime(NOTICE_SHOWN_MS - 1);
      expect(host()).not.toBeNull();

      vi.advanceTimersByTime(1);
      expect(host()).toBeNull();
    });

    it("takes its action off at once when told, so a press on it runs nothing", () => {
      const run = vi.fn();
      saveStatus.notify({ action: { label: "Undo", run }, label: "Moved" });

      saveStatus.withdrawTheAction();
      retryButton()?.click();

      expect(retryButton()?.hidden).toBe(true);
      expect(run).not.toHaveBeenCalled();
      expect(label()).toBe("Moved");
    });

    it("keeps the Retry of a save that failed when told to take the action of a notice off", () => {
      saveStatus.show("failed");

      saveStatus.withdrawTheAction();

      expect(retryButton()?.hidden).toBe(false);
    });

    it("keeps its buttons on one line at their own width and wraps a long name whole instead of cutting it short", () => {
      saveStatus.notify({ label: "Saved as a draft of Page · Home copy" });
      const shown = host()?.shadowRoot?.querySelector("style")?.textContent ?? "";

      expect(shown).toContain("width: max-content");
      expect(shown).toContain("white-space: nowrap");
      expect(shown).toMatch(/span \{[^}]*white-space: normal/u);
      expect(shown).not.toContain("text-overflow: ellipsis");
    });

    it("looks like a failure when it tells one", () => {
      saveStatus.notify({ hasFailed: true, label: "Not done" });

      expect(shownStatus()).toBe("failed");
      expect(retryButton()?.hidden).toBe(true);
    });

    it("asks to reload the page and stays until the editor does", () => {
      saveStatus.notify({ asksToReload: true, hasFailed: true, label: "Changed elsewhere" });

      vi.advanceTimersByTime(NOTICE_SHOWN_MS * 2);
      expect(retryButton()?.textContent).toBe("Reload");
      retryButton()?.click();

      expect(onReload).toHaveBeenCalledOnce();
    });

    it("never takes the place of a save that failed, whose Retry stays", () => {
      const undo = vi.fn();
      saveStatus.show("failed");

      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });
      retryButton()?.click();

      expect(label()).toBe("Not saved");
      expect(onRetry).toHaveBeenCalledOnce();
      expect(undo).not.toHaveBeenCalled();
    });

    it("takes the place of a save that is on its way, and keeps it when that save ends", () => {
      saveStatus.show("saving");

      saveStatus.notify({ action: { label: "Undo", run: vi.fn() }, label: "Moved" });
      saveStatus.show("saved");

      expect(label()).toBe("Moved");
      expect(retryButton()?.textContent).toBe("Undo");
    });

    it("is shown again after a save that ended or once the status left the page", () => {
      saveStatus.show("saved");
      saveStatus.notify({ label: "Moved" });
      expect(label()).toBe("Moved");

      saveStatus.show("failed");
      saveStatus.remove();
      saveStatus.notify({ label: "Duplicated" });
      expect(label()).toBe("Duplicated");
    });

    it("gives way to the status of a save that follows, whose button retries again", () => {
      const undo = vi.fn();
      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });

      saveStatus.show("failed");
      retryButton()?.click();

      expect(label()).toBe("Not saved");
      expect(onRetry).toHaveBeenCalledOnce();
      expect(undo).not.toHaveBeenCalled();
    });
  });

  describe("in the look of a toast of the Payload admin", () => {
    const tone = () =>
      host()?.shadowRoot?.querySelector('[role="status"]')?.getAttribute("data-tone");
    const styles = () => host()?.shadowRoot?.querySelector("style")?.textContent ?? "";

    it.each([
      ["saving", "default"],
      ["unsaved", "info"],
      ["in-form", "info"],
      ["saved", "success"],
      ["failed", "error"],
    ] as const)("tells %s in the %s colours", (status, colours) => {
      saveStatus.show(status);

      expect(tone()).toBe(colours);
    });

    it.each([
      ["a done operation", { label: "Moved" }, "success"],
      ["one on its way", { isPending: true, label: "Moving…" }, "default"],
      ["one that asks for something", { label: "Added", staysUntilDismissed: true }, "info"],
      ["a failure", { hasFailed: true, label: "Not done" }, "error"],
    ])("tells %s in its colours", (_case, notice, colours) => {
      saveStatus.notify(notice);

      expect(tone()).toBe(colours);
    });

    it("takes the colours of the admin in light and in dark, and sits in its corner", () => {
      saveStatus.show("saved");

      expect(styles()).toContain("--ve-toast-success-bg: rgb(218, 237, 248)");
      expect(styles()).toMatch(
        /prefers-color-scheme: dark[\s\S]*--ve-toast-success-bg: rgb\(19, 44, 58\)/u
      );
      expect(styles()).toContain("right: 30px");
      expect(styles()).toContain("bottom: 30px");
    });

    it("can always be dismissed", () => {
      saveStatus.show("saving");

      const dismiss = host()?.shadowRoot?.querySelector<HTMLButtonElement>("[data-dismiss]");
      expect(dismiss?.hidden).toBe(false);
      dismiss?.click();

      expect(host()).toBeNull();
    });
  });

  describe("of saves that follow an operation with Undo", () => {
    const undo = vi.fn();
    const button = () => host()?.shadowRoot?.querySelector("button");

    beforeEach(() => {
      undo.mockClear();
      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });
    });

    it("keeps Undo on the notice of its own operation, which a Saved that follows does not replace", () => {
      saveStatus.show("saved");

      expect(document.querySelectorAll(`[${DATA_VE_SAVE_STATUS_ATTR}]`)).toHaveLength(1);
      expect(label()).toBe("Moved");
      button()?.click();
      expect(undo).toHaveBeenCalledOnce();
    });

    it("shows no Undo next to the save of an edit made after the operation", () => {
      saveStatus.show("saving");
      expect(label()).toBe("Saving…");
      expect(button()?.hidden).toBe(true);

      saveStatus.show("saved");

      expect(label()).toBe("Saved");
      expect(button()?.hidden).toBe(true);
    });

    it("keeps the toast for as long as Undo was given, not only for a saved moment", () => {
      vi.advanceTimersByTime(SAVED_SHOWN_MS);
      saveStatus.show("saved");

      vi.advanceTimersByTime(NOTICE_SHOWN_MS - SAVED_SHOWN_MS - 1);
      expect(button()?.hidden).toBe(false);

      vi.advanceTimersByTime(1);
      expect(host()).toBeNull();
    });

    it("gives its place to a failure with Retry, and the Saved after it carries no Undo", () => {
      saveStatus.show("failed");
      expect(button()?.textContent).toBe("Retry");

      saveStatus.show("saved");

      expect(button()?.hidden).toBe(true);
    });

    it("offers no Undo once its time is over", () => {
      vi.advanceTimersByTime(NOTICE_SHOWN_MS - 1);
      saveStatus.show("saving");
      vi.advanceTimersByTime(1);

      saveStatus.show("saved");

      expect(button()?.hidden).toBe(true);
    });

    it("offers no Undo once it was pressed or taken off", () => {
      button()?.click();
      saveStatus.show("saved");
      expect(button()?.hidden).toBe(true);

      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });
      saveStatus.withdrawTheAction();
      saveStatus.show("saved");
      expect(button()?.hidden).toBe(true);
    });
  });

  describe("of the Undo of a row the page added", () => {
    const undo = vi.fn();
    const button = () => host()?.shadowRoot?.querySelector("button");

    beforeEach(() => {
      undo.mockClear();
    });

    it("is taken off once a text is typed after it, so it never removes what was typed", () => {
      saveStatus.notify({
        action: { isOfANewRow: true, label: "Undo", run: undo },
        label: "Added",
      });

      saveStatus.show("unsaved");
      saveStatus.show("saved");

      expect(button()?.hidden).toBe(true);
    });

    it("is not shown on the saves of a text typed after an operation on a row that was there", () => {
      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });

      saveStatus.show("unsaved");
      saveStatus.show("saved");

      expect(button()?.hidden).toBe(true);
    });

    it("leaves a notice that stays until dismissed once its time is over, and does nothing after it", () => {
      saveStatus.notify({
        action: { isOfANewRow: true, label: "Undo", run: undo, until: Date.now() + 1000 },
        label: "Added — fill it in",
        staysUntilDismissed: true,
      });
      const pressedLate = button();

      vi.advanceTimersByTime(1000);

      expect(label()).toBe("Added — fill it in");
      expect(button()?.hidden).toBe(true);
      pressedLate?.click();
      expect(undo).not.toHaveBeenCalled();
    });
  });

  describe("of an operation done while a save is on its way", () => {
    it("offers its Undo on its own notice, which the end of that save leaves in place", () => {
      const undo = vi.fn();
      saveStatus.show("saving");

      saveStatus.notify({ action: { label: "Undo", run: undo }, label: "Moved" });
      saveStatus.show("saved");

      expect(label()).toBe("Moved");
      retryButton()?.click();
      expect(undo).toHaveBeenCalledOnce();
    });
  });

  describe("of a save of another document", () => {
    const link = () => host()?.shadowRoot?.querySelector("a");
    const open = vi.fn();
    const HEADER = {
      href: "https://cms.example.com/admin/collections/header/3",
      name: "Header",
      open,
    };

    it("names the document saved as a draft and links to it", () => {
      saveStatus.show("saved", undefined, HEADER);

      expect(label()).toBe("Saved as a draft of Header");
      expect(link()?.hidden).toBe(false);
      expect(link()?.textContent).toBe("Open");
      expect(link()?.getAttribute("href")).toBe(HEADER.href);
    });

    it("opens the document through the handler it was given", () => {
      saveStatus.show("saved", undefined, HEADER);

      link()?.click();

      expect(open).toHaveBeenCalledTimes(1);
    });

    it("stays longer than a plain save, so the link can be reached", () => {
      saveStatus.show("saved", undefined, HEADER);

      vi.advanceTimersByTime(SAVED_SHOWN_MS);
      expect(host()).not.toBeNull();

      vi.advanceTimersByTime(SAVED_DOCUMENT_SHOWN_MS - SAVED_SHOWN_MS);
      expect(host()).toBeNull();
    });

    it("is replaced by the next status", () => {
      saveStatus.show("saved", undefined, HEADER);

      saveStatus.show("in-form");

      expect(label()).toBe("In the admin form, not saved yet");
      expect(link()?.hidden).toBe(true);
    });
  });

  describe("of an operation on a row taller than the window, whose toolbar sits above its corner", () => {
    let row: HTMLElement;
    let toolbar: DOMRect;
    let badge: DOMRect[];
    const size = { innerHeight: window.innerHeight, innerWidth: window.innerWidth };

    const sized = () => {
      const status = host() as HTMLElement;
      vi.spyOn(status, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(0, 0, 150, 32)
      );
      window.dispatchEvent(new Event("resize"));
    };

    const placedAt = () => [host()?.style.left, host()?.style.top];

    const notifyOfTheRow = () => {
      saveStatus.follow(row, () => [toolbar, ...badge]);
      saveStatus.notify({ action: { label: "Undo", run: vi.fn() }, label: "Moved" });
      sized();
    };

    beforeEach(() => {
      Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
      row = document.createElement("section");
      document.body.append(row);
      vi.spyOn(row, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(40, 100, 800, 1500)
      );
      toolbar = new DOMRect(39, 71, 120, 28);
      badge = [];
    });

    afterEach(() => {
      row.remove();
      Object.defineProperty(window, "innerHeight", { configurable: true, value: size.innerHeight });
      Object.defineProperty(window, "innerWidth", { configurable: true, value: size.innerWidth });
    });

    it("would lie over the toolbar where the status of an edit goes, above the corner of the row", () => {
      saveStatus.follow(row);
      saveStatus.notify({ label: "Moved" });
      sized();

      expect(placedAt()).toEqual(["40px", "60px"]);
    });

    describe("once it is shown", () => {
      const moveTheRowTo = (top: number) =>
        vi
          .spyOn(row, "getBoundingClientRect")
          .mockImplementation(() => new DOMRect(40, top, 800, 300));

      beforeEach(() => {
        toolbar = new DOMRect(600, 71, 120, 28);
        moveTheRowTo(100);
        notifyOfTheRow();
      });

      it("stays where it appeared when its row moves or is rendered again, so a click aimed at Undo still hits it", () => {
        const first = placedAt();

        moveTheRowTo(420);
        saveStatus.placeAgain();
        window.dispatchEvent(new Event("scroll"));
        const rendered = document.createElement("section");
        document.body.append(rendered);
        vi.spyOn(rendered, "getBoundingClientRect").mockImplementation(
          () => new DOMRect(40, 500, 800, 200)
        );
        saveStatus.follow(rendered, () => [toolbar]);
        rendered.remove();

        expect(first).toEqual(["40px", "408px"]);
        expect(placedAt()).toEqual(first);
      });

      it("stays there for the next notice as well, and when its row is gone from the page", () => {
        const first = placedAt();

        row.remove();
        saveStatus.placeAgain();
        saveStatus.notify({ label: "Undone" });

        expect(placedAt()).toEqual(first);
      });

      it("finds a new place inside the window for a longer notice that would end past its edge where the one before stood", () => {
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 300 });
        const status = host() as HTMLElement;
        vi.spyOn(status, "getBoundingClientRect").mockImplementation(
          () => new DOMRect(0, 0, 280, 32)
        );

        saveStatus.notify({ label: "Saved as a draft of Footer · a long name" });

        const [left] = placedAt().map((px) => Number.parseFloat(px ?? ""));
        expect(Number.isNaN(left) || (left as number) + 280 <= 300 - 8).toBe(true);
        expect(placedAt()).not.toEqual(["40px", "408px"]);
      });

      it("finds a new place for the next notice when the toolbar has come to lie where it stood", () => {
        const first = placedAt();
        const [left, top] = first.map((px) => Number.parseFloat(px ?? "")) as [number, number];

        toolbar = new DOMRect(left + 20, top, 120, 28);
        saveStatus.notify({ label: "Saved as a draft of Footer · Cadence" });

        const [movedLeft, movedTop] = placedAt().map((px) => Number.parseFloat(px ?? "")) as [
          number,
          number,
        ];
        const isApart =
          movedLeft + 150 <= toolbar.left ||
          toolbar.right <= movedLeft ||
          movedTop + 32 <= toolbar.top ||
          toolbar.bottom <= movedTop;
        expect(isApart).toBe(true);
      });

      it("stays as well when the toolbar of the row the pointer went to comes to lie where it is", () => {
        const first = placedAt();

        toolbar = new DOMRect(30, 400, 120, 28);
        saveStatus.placeAgain();
        saveStatus.follow(row, () => [toolbar]);

        expect(placedAt()).toEqual(first);
      });

      it("stays in its place when its row is gone and the page under it is something else, and takes no click but on its button", () => {
        const first = placedAt();
        const styles = host()?.shadowRoot?.querySelector("style")?.textContent ?? "";

        row.remove();
        saveStatus.placeAgain();
        window.dispatchEvent(new Event("scroll"));

        expect(placedAt()).toEqual(first);
        expect(styles).toMatch(/:host \{[^}]*pointer-events: none;/u);
        expect(styles).toMatch(/button,\s*a \{\s*pointer-events: auto;/u);
      });

      it("can be dismissed, as when it asks for a reload, which no time takes away", () => {
        const dismiss = () =>
          host()?.shadowRoot?.querySelector<HTMLButtonElement>("[data-dismiss]") ?? null;
        expect(dismiss()?.hidden).toBe(false);

        saveStatus.notify({ asksToReload: true, hasFailed: true, label: "Changed elsewhere" });

        expect(dismiss()?.hidden).toBe(false);
        expect(dismiss()?.getAttribute("aria-label")).toBe(DISMISS_LABEL);

        dismiss()?.click();

        expect(host()).toBeNull();
      });

      it("is taken back by the one who gave it, and only while it is still the notice shown", () => {
        saveStatus.notify({ hasFailed: true, label: "Not answering", staysUntilDismissed: true });
        saveStatus.withdraw("Another notice");
        expect(host()).not.toBeNull();

        saveStatus.withdraw("Not answering");
        expect(host()).toBeNull();
      });

      it("stays until it is dismissed when it says so, as the word that the admin does not answer does", () => {
        vi.useFakeTimers();
        saveStatus.notify({
          hasFailed: true,
          label: "The admin is not answering",
          staysUntilDismissed: true,
        });

        vi.advanceTimersByTime(NOTICE_SHOWN_MS * 5);
        const dismiss = host()?.shadowRoot?.querySelector<HTMLButtonElement>("[data-dismiss]");
        expect(dismiss?.hidden).toBe(false);

        dismiss?.click();
        vi.useRealTimers();

        expect(host()).toBeNull();
      });

      it("names the document a row operation saved a draft of, with the link that opens it and its Undo", () => {
        const open = vi.fn();
        saveStatus.notify({
          action: { label: "Undo", run: vi.fn() },
          document: { href: "/admin/collections/header/3", name: "Header", open },
          label: "Moved",
        });
        const shadow = host()?.shadowRoot;

        expect(shadow?.querySelector("span")?.textContent).toBe("Saved as a draft of Header");
        expect(shadow?.querySelector("a")?.getAttribute("href")).toBe(
          "/admin/collections/header/3"
        );
        expect(shadow?.querySelector("a")?.hidden).toBe(false);
        expect(shadow?.querySelector("button")?.textContent).toBe("Undo");

        shadow
          ?.querySelector("a")
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        expect(open).toHaveBeenCalledTimes(1);
      });

      describe("and its time runs", () => {
        const over = (type: string) => host()?.dispatchEvent(new Event(type));

        beforeEach(() => {
          vi.useFakeTimers();
          saveStatus.notify({ action: { label: "Undo", run: vi.fn() }, label: "Moved" });
        });

        afterEach(() => {
          vi.useRealTimers();
        });

        it("is gone after its time when nothing holds it", () => {
          vi.advanceTimersByTime(NOTICE_SHOWN_MS);

          expect(host()).toBeNull();
        });

        it("stays for as long as the pointer is over it, then for the time it had left", () => {
          vi.advanceTimersByTime(NOTICE_SHOWN_MS - 3000);
          over("pointerenter");
          vi.advanceTimersByTime(NOTICE_SHOWN_MS * 3);
          expect(host()).not.toBeNull();

          over("pointerleave");
          vi.advanceTimersByTime(2999);
          expect(host()).not.toBeNull();

          vi.advanceTimersByTime(1);
          expect(host()).toBeNull();
        });

        it("stays a moment after the pointer left it at the very end of its time", () => {
          vi.advanceTimersByTime(NOTICE_SHOWN_MS - 100);
          over("pointerenter");
          over("pointerleave");

          vi.advanceTimersByTime(SHOWN_AFTER_HELD_MS - 1);
          expect(host()).not.toBeNull();

          vi.advanceTimersByTime(1);
          expect(host()).toBeNull();
        });

        it("stays while the focus is in it, such as on Undo reached with the keyboard", async () => {
          const undo = host()?.shadowRoot?.querySelector("button") as HTMLButtonElement;
          undo.focus();
          vi.advanceTimersByTime(NOTICE_SHOWN_MS * 2);
          expect(host()).not.toBeNull();

          undo.blur();
          await vi.advanceTimersByTimeAsync(NOTICE_SHOWN_MS);

          expect(host()).toBeNull();
        });

        it("keeps a notice that comes while the pointer is over it, such as Undone after a press on Undo", () => {
          over("pointerenter");
          saveStatus.notify({ label: "Undone" });
          vi.advanceTimersByTime(NOTICE_SHOWN_MS * 2);
          expect(host()).not.toBeNull();

          over("pointerleave");
          vi.advanceTimersByTime(NOTICE_SHOWN_MS);

          expect(host()).toBeNull();
        });
      });

      it("is placed by its row again once it was gone and another notice comes", () => {
        saveStatus.remove();
        moveTheRowTo(300);

        notifyOfTheRow();

        expect(placedAt()).toEqual(["40px", "608px"]);
      });

      it("gives its place up for the status of an edit, which follows what is edited", () => {
        const edited = document.createElement("p");
        document.body.append(edited);
        const at = vi
          .spyOn(edited, "getBoundingClientRect")
          .mockImplementation(() => new DOMRect(300, 200, 200, 20));
        saveStatus.follow(edited);
        saveStatus.show("saving");
        expect(placedAt()).toEqual(["300px", "228px"]);

        at.mockImplementation(() => new DOMRect(300, 260, 200, 20));
        saveStatus.placeAgain();

        expect(placedAt()).toEqual(["300px", "288px"]);
        edited.remove();
      });
    });

    it("goes beside the toolbar on its line, after its end, so the next click still hits the toolbar", () => {
      notifyOfTheRow();

      expect(placedAt()).toEqual(["167px", "71px"]);
    });

    it("goes past the Edit badge as well when that lies after the toolbar", () => {
      badge = [new DOMRect(165, 71, 60, 24)];

      notifyOfTheRow();

      const [left, top] = placedAt().map((px) => Number.parseFloat(px ?? ""));
      for (const taken of [toolbar, ...badge]) {
        const isApart =
          (left as number) + 150 <= taken.left ||
          taken.right <= (left as number) ||
          (top as number) + 32 <= taken.top ||
          taken.bottom <= (top as number);
        expect(isApart).toBe(true);
      }
    });

    it("goes before the toolbar when the window ends after it", () => {
      toolbar = new DOMRect(872, 71, 120, 28);
      vi.spyOn(row, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(873, 100, 120, 1500)
      );

      notifyOfTheRow();

      expect(placedAt()).toEqual(["714px", "71px"]);
    });

    it("lies whole inside a narrow window beside a toolbar near its right edge, before the toolbar", () => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 1215 });
      toolbar = new DOMRect(1000, 600, 213, 28);
      vi.spyOn(row, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(1001, 629, 178, 24)
      );

      notifyOfTheRow();

      const [left] = placedAt().map((px) => Number.parseFloat(px ?? ""));
      expect((left as number) + 150).toBeLessThanOrEqual(1215 - 8);
      expect(left as number).toBeGreaterThanOrEqual(8);
    });

    it("goes below the toolbar rather than beside it when beside it would lie over the row it tells of", () => {
      vi.spyOn(row, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(160, 208, 680, 45)
      );
      toolbar = new DOMRect(0, 235, 266, 28);

      notifyOfTheRow();

      expect(placedAt()).toEqual(["160px", "271px"]);
    });

    it("goes above the toolbar, clear of its row, when neither side of it is free", () => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 200 });
      toolbar = new DOMRect(8, 71, 184, 28);

      notifyOfTheRow();

      expect(placedAt()).toEqual(["40px", "31px"]);
    });

    it("goes below the toolbar over its row when no place clear of the row is free", () => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: 200 });
      toolbar = new DOMRect(8, 71, 184, 28);
      badge = [new DOMRect(0, 0, 200, 70)];

      notifyOfTheRow();

      expect(placedAt()).toEqual(["40px", "107px"]);
    });

    it("goes to another corner of the window when its own is taken as well", () => {
      toolbar = new DOMRect(0, 0, 160, 800);
      badge = [new DOMRect(800, 700, 200, 100)];

      notifyOfTheRow();

      expect(placedAt()).toEqual(["820px", "30px"]);
    });

    it("keeps its own corner when every corner is taken", () => {
      toolbar = new DOMRect(0, 0, 1000, 800);

      notifyOfTheRow();

      expect(placedAt()).toEqual(["", ""]);
    });

    it("stays when the toolbar moves onto it, and lies above the toolbar", () => {
      notifyOfTheRow();

      toolbar = new DOMRect(160, 71, 120, 28);
      saveStatus.placeAgain();

      expect(placedAt()).toEqual(["167px", "71px"]);
      expect(host()?.shadowRoot?.querySelector("style")?.textContent).toContain(
        "z-index: 2147483647"
      );
    });

    it("keeps the place of an edit status for a text edited after that", () => {
      notifyOfTheRow();

      saveStatus.follow(row);
      saveStatus.show("unsaved");

      expect(placedAt()).toEqual(["40px", "60px"]);
    });
  });

  describe("in a page taller than the part of it the editor sees, such as a preview frame sized to a device", () => {
    const TALL_FRAME = 4000;
    let edited: HTMLElement;
    let drawn: DOMRect;
    const size = { innerHeight: window.innerHeight };

    const placedAt = () => [host()?.style.left, host()?.style.top];

    beforeEach(() => {
      Object.defineProperty(window, "innerHeight", { configurable: true, value: TALL_FRAME });
      edited = document.createElement("p");
      edited.contentEditable = "true";
      edited.textContent = "Edited text";
      document.body.append(edited);
      drawn = new DOMRect(100, 2600, 300, 40);
      vi.spyOn(edited, "getBoundingClientRect").mockImplementation(() => drawn);
      edited.focus();
      document.getSelection()?.collapse(edited.firstChild, 3);
      saveStatus.follow(edited);
    });

    afterEach(() => {
      edited.remove();
      document.getSelection()?.removeAllRanges();
      Object.defineProperty(window, "innerHeight", { configurable: true, value: size.innerHeight });
    });

    it("shows right below the text the editor edits, where the editor looks, instead of at the bottom of the frame", () => {
      saveStatus.show("unsaved");

      expect(placedAt()).toEqual(["100px", "2648px"]);
      expect(host()?.style.bottom).toBe("auto");
    });

    it("stays by the edited text once the edit ended and the save runs", () => {
      saveStatus.show("unsaved");
      edited.blur();
      document.getSelection()?.removeAllRanges();

      saveStatus.show("saving");

      expect(placedAt()).toEqual(["100px", "2648px"]);
    });

    it("stays by the edited text when the edit ended with a click on another element, which holds the focus and the caret then", () => {
      const clicked = document.createElement("p");
      clicked.contentEditable = "true";
      clicked.textContent = "Clicked text";
      document.body.append(clicked);
      vi.spyOn(clicked, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(1300, 880, 200, 20)
      );
      saveStatus.show("unsaved");

      clicked.focus();
      document.getSelection()?.collapse(clicked.firstChild, 2);
      saveStatus.show("saving");
      saveStatus.show("saved");
      clicked.remove();

      expect(placedAt()).toEqual(["100px", "2648px"]);
    });

    it("goes back to its corner once the edited text left the page", () => {
      saveStatus.show("unsaved");

      edited.remove();
      saveStatus.show("saved");

      expect(placedAt()).toEqual(["", ""]);
    });

    it("shows above the edited text when there is no room below it", () => {
      drawn = new DOMRect(100, TALL_FRAME - 30, 300, 20);

      saveStatus.show("unsaved");

      expect(placedAt()).toEqual(["100px", `${TALL_FRAME - 30 - 8}px`]);
    });

    it("follows the edited text when the page scrolls", () => {
      saveStatus.show("unsaved");
      drawn = new DOMRect(100, 1200, 300, 40);

      window.dispatchEvent(new Event("scroll"));

      expect(placedAt()).toEqual(["100px", "1248px"]);
    });

    it("goes back to its corner while the edited text is out of view", () => {
      drawn = new DOMRect(100, TALL_FRAME + 500, 300, 40);

      saveStatus.show("unsaved");

      expect(placedAt()).toEqual(["", ""]);
    });
  });
});
