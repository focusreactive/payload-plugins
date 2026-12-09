(() => {
  const d = window.__d;
  const pw = (...a) => window.__pw(...a);
  const frameEl = () => document.querySelector("iframe");
  const fdoc = () => frameEl()?.contentDocument;
  const fq = (sel) => fdoc()?.querySelector(sel);
  const path = (p) => fq(`[data-ve-path="${p}"]`);
  const shadowOf = (sel) => fq(sel)?.shadowRoot;
  const rowAction = (a) =>
    shadowOf("[data-ve-layer=rows]")?.querySelector(`[data-ve-row-action=${a}]`);
  const toggleBtn = (mode) =>
    shadowOf("[data-ve-toggle]")?.querySelector(`button[data-mode=${mode}]`);
  const blockRows = () => [...fdoc().querySelectorAll('[data-ve-row][data-ve-row-path="blocks"]')];
  const toPage = (r) => {
    const fe = frameEl();
    const fr = fe.getBoundingClientRect();
    const k = fr.width / fe.offsetWidth;
    return { x: fr.left + r.x * k, y: fr.top + r.y * k, w: r.width * k, h: r.height * k };
  };
  const textRect = (el, word, atEnd) => {
    const doc = el.ownerDocument;
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let hit = null;
    let node;
    while ((node = walker.nextNode())) {
      if (word ? node.textContent.includes(word) : node.textContent.trim()) {
        hit = node;
        if (word) break;
      }
    }
    if (!hit) throw new Error("no text " + word);
    const range = doc.createRange();
    if (word) {
      const i = hit.textContent.indexOf(word);
      range.setStart(hit, i);
      range.setEnd(hit, i + word.length);
    } else {
      const t = hit.textContent.replace(/\s+$/, "");
      range.setStart(hit, t.length - 1);
      range.setEnd(hit, t.length);
    }
    const rects = range.getClientRects();
    return toPage(atEnd ? rects[rects.length - 1] : rects[0]);
  };
  const hoverEl = async (el, dy = 0) => {
    const [x, y] = d.centerOf(el);
    await d.moveCursorTo(x, y + dy);
  };
  const say = (html, ms) => d.caption(html, ms);
  const typeReal = (text, delay = 75) => pw("type", text, delay);
  const textOf = () => fdoc().body.textContent;
  const saved = () => !document.body.textContent.includes("Saving");
  const adminStatus = () => document.querySelector(".doc-controls__status");
  const pending = () => fdoc().querySelector("[data-ve-foreseen]");
  const cutWait = async (fn, ms = 30000) => {
    const from = Date.now();
    await d.waitFor(fn, ms);
    const to = Date.now();
    if (to - from > 700) (window.__cuts = window.__cuts || []).push([from + 350, to - 80]);
  };

  window.__steps = {
    async intro() {
      if (!frameEl())
        [...document.querySelectorAll("button")]
          .find((b) => b.getAttribute("aria-label") === "Live Preview")
          ?.click();
      await d.waitFor(() => fq("[data-ve-toggle]"));
      [...document.querySelectorAll("button.popup-button-list__button")]
        .find((b) => b.textContent.trim() === "75%")
        ?.click();
      await d.waitFor(
        () => frameEl().getBoundingClientRect().width / frameEl().offsetWidth < 0.8,
        5000
      );
      await d.sleep(500);
      toggleBtn("hover").click();
      fdoc().scrollingElement.scrollTo({ top: 0 });
      document.scrollingElement.scrollTo({ top: 0 });
      await d
        .waitFor(() => fq('img[alt^="Cadence logo"]')?.naturalWidth > 0, 8000)
        .catch(() => null);
      await d.moveCursorTo(1100, 860);
      d.hideCursor();
      await d.sleep(2200);
      await d.untitle();
    },

    async overview() {
      await d.click(toggleBtn("always"), false);
      await d.moveCursorTo(1300, 180);
      d.hideCursor();
      await d.sleep(500);
      await d.spot(frameEl(), "Every text on the page is <b>editable</b>", undefined, true);
    },

    async clickToEdit() {
      d.unframe();
      d.hideCaption();
      const h1 = path("hero.0.heading.title");
      await hoverEl(h1);
      const badge = await d.waitFor(() => {
        const b = fq("[data-ve-layer=badge] a[data-ve-for]");
        return b && b.getBoundingClientRect().width > 0 && b;
      }, 5000);
      await d.sleep(300);
      await d.click(badge, false);
      await d.waitFor(() => document.activeElement?.id === "field-hero__0__heading__title");
      d.hideCursor();
      await d.sleep(700);
      await d.spot(
        [d.field("hero__0__heading__title"), h1],
        "<b>Click</b> a text, jump to its field",
        undefined,
        true
      );
    },

    async instant() {
      d.unframe();
      d.hideCaption();
      const ta = document.querySelector("#field-hero__0__heading__description");
      const p = path("hero.0.heading.description");
      await d.click(ta, false);
      ta.setSelectionRange(ta.value.length, ta.value.length);
      d.hideCursor();
      d.frame([ta, p]);
      await d.sleep(400);
      const c = say("Typing shows <b>instantly</b>, before saving");
      await typeReal(" Now in real time.", 85);
      await c;
    },

    async typeOnPage() {
      d.unframe();
      d.hideCaption();
      const label = path("blocks.0.items.3.label");
      await d.scrollTo(label, 0.4);
      const r = textRect(label, null, true);
      await d.tapAt(r.x + r.w + 2, r.y + r.h / 2);
      await d.waitFor(() => fdoc().querySelector("[data-ve-editing]"));
      const sel = fdoc().getSelection();
      const editing = fdoc().querySelector("[data-ve-editing]");
      sel.selectAllChildren(editing);
      sel.collapseToEnd();
      d.hideCursor();
      d.frame(
        path("blocks.0.items.3.value")?.closest("[data-ve-row]")
          ? [path("blocks.0.items.3.value"), label]
          : label
      );
      await d.sleep(300);
      const c = say("Or <b>type right on the page</b>");
      await typeReal(" worldwide", 90);
      await d.sleep(300);
      await pw("press", "Enter");
      await c;
    },

    async heading() {
      d.unframe();
      d.hideCaption();
      const content = path("blocks.1.content");
      await d.scrollTo(content, 0.35);
      const first = content.querySelector("p");
      const r = textRect(first, null, true);
      await d.tapAt(r.x + r.w + 1, r.y + r.h / 2);
      const editor = await d.waitFor(() => fq("[data-lexical-editor]"));
      await d.sleep(300);
      d.hideCursor();
      d.frame(editor);
      await d.sleep(300);
      const c = say("Type <b># and it's a heading</b>");
      await pw("press", "Enter");
      d.frame(editor);
      await typeReal("# Works your way", 95);
      d.frame(editor);
      await c;
    },

    async format() {
      d.hideCaption();
      const editor = fq("[data-lexical-editor]");
      const r = textRect(editor, "backlog");
      await d.moveCursorTo(r.x + r.w / 2, r.y + r.h / 2);
      await pw("dblclick", r.x + r.w / 2, r.y + r.h / 2);
      await d.sleep(500);
      const tb = () => shadowOf("[data-ve-rich-text-toolbar]");
      const bold = tb().querySelector('button[aria-label="Bold"]');
      d.frame([editor, bold]);
      const c = say("<b>Format</b> without leaving the page");
      await d.click(bold, false);
      await d.sleep(400);
      await d.click(tb().querySelector('button[aria-label="Italic"]'), false);
      await c;
      d.unframe();
      d.hideCaption();
      await d.tapAt(592, 720);
      d.hideCursor();
      await d.waitFor(() => !fq("[data-lexical-editor]"), 5000).catch(() => null);
    },

    async addBlock() {
      d.unframe();
      d.hideCaption();
      const stats = blockRows()[0];
      await d.scrollTo(stats, 0.3);
      await hoverEl(stats);
      await d.sleep(400);
      await d.click(rowAction("add-after"), false);
      await d.waitFor(() => shadowOf("[data-ve-block-picker]")?.querySelector("button"));
      await d.sleep(700);
      const item = [...shadowOf("[data-ve-block-picker]").querySelectorAll("button")].find(
        (b) => b.textContent.trim() === "Newsletter signup"
      );
      await d.click(item, false);
      d.hideCursor();
      await d.sleep(500);
      await cutWait(
        () =>
          !pending() && blockRows().some((row) => row.textContent.includes("One thoughtful email"))
      );
      await d.sleep(300);
      const added = blockRows().find((row) => row.textContent.includes("One thoughtful email"));
      await d.scrollTo(added, 0.4);
      d.frame(added);
      await d.sleep(350);
      await say("<b>Add a block</b>, rendered right away");
    },

    async rows() {
      d.unframe();
      d.hideCaption();
      const stats = blockRows()[0];
      await d.scrollTo(stats, 0.28);
      await hoverEl(stats);
      await say("<b>Move, duplicate, hide</b> blocks in place");
      const count = blockRows().length;
      await d.click(rowAction("duplicate"), false);
      await d.sleep(400);
      await cutWait(() => blockRows().length > count && !pending());
      await d.sleep(700);
      await hoverEl(blockRows()[1]);
      await d.sleep(350);
      await d.click(rowAction("visibility"), false);
      await d.sleep(400);
      await cutWait(() => blockRows()[1].hasAttribute("data-ve-row-hidden") && !pending());
      await d.sleep(700);
      await hoverEl(blockRows()[1]);
      await d.sleep(350);
      await d.click(rowAction("up"), false);
      d.hideCursor();
      await d.sleep(400);
      await cutWait(() => blockRows()[0].hasAttribute("data-ve-row-hidden") && !pending());
      await d.sleep(1400);
    },

    async follow() {
      d.hideCaption();
      const close = document.querySelector("button.stacked-editing__close");
      if (close) {
        await d.click(close, false);
        await d.sleep(700);
      }
      const heads = [...document.querySelectorAll(".blocks-field__block-header")];
      const head = ["Let the busywork run itself.", "Plan in the shape that fits the work."]
        .map((t) => heads.find((h) => h.textContent.includes(t)))
        .find((h) => h && h.getBoundingClientRect().bottom < innerHeight - 12);
      if (!head) throw new Error("no admin row header in view");
      const label =
        [...head.querySelectorAll("*")].find(
          (e) => e.childElementCount === 0 && e.textContent.trim().endsWith(".")
        ) || head;
      await d.click(label, false);
      d.hideCursor();
      await d.sleep(300);
      d.frame(frameEl());
      await say("Preview <b>follows</b> the form");
    },

    async publish() {
      d.unframe();
      d.hideCaption();
      await d.waitFor(saved, 15000);
      const btn = [...document.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === "Publish changes"
      );
      d.frame([adminStatus(), btn]);
      await d.sleep(500);
      await say("Drafts until you <b>publish</b>");
      await d.click(btn, false);
      const clicked = Date.now();
      d.hideCursor();
      await d.waitFor(() => adminStatus()?.textContent.includes("Published"), 30000);
      (window.__cuts = window.__cuts || []).push([clicked + 500, Date.now() - 150]);
      d.frame([adminStatus(), btn]);
      await d.sleep(1600);
      d.unframe();
      await d.sleep(400);
    },

    async outro() {
      await d.title("payload-plugin-visual-editing", "@focus-reactive · open source", 3000);
    },
  };

  window.__run = (names) => {
    document.documentElement.dataset.dir = "running";
    window.__log = [];
    (async () => {
      for (const n of names) {
        try {
          await window.__steps[n]();
          window.__log.push(n + ": ok");
        } catch (e) {
          window.__log.push(n + ": " + e);
        }
      }
      document.documentElement.dataset.dir = "done";
    })();
    return "started";
  };
  return Object.keys(window.__steps);
})();
