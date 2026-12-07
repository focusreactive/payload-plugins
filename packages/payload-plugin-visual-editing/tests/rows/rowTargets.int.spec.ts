import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { FieldTracker } from "../../src/client/overlay/fieldTracker";
import type { PageRow, RowTargets } from "../../src/client/rows/rowTargets";

import { createFieldTracker } from "../../src/client/overlay/fieldTracker";
import { createRowTargets } from "../../src/client/rows/rowTargets";
import { applyVisualEditingRow, applyVisualEditingRows } from "../../src/client/visualEditingRow";
import { DATA_VE_LAYER_ATTR } from "../../src/client/overlay/constants";
import { rowAddressOf, rowsFieldAddressOf } from "../../src/shared/rowOperation";

import { markedText } from "../support/markedData";
import { flushMutations } from "../support/time";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const OWNER = { collection: "pages", id: "7" };

const HEADER = { collectionSlug: "header", kind: "global" } as const;

const textOfRow = (visible: string, path: string, key: string, document: object = PAGE) =>
  markedText(visible, { ...PAGE, ...document, key, path });

const element = (tag: string, ...children: (Node | string)[]): HTMLElement => {
  const created = document.createElement(tag);
  created.append(...children);
  return created;
};

const idsOf = (rows: readonly PageRow[]) => rows.map(({ path, rowId }) => `${path}:${rowId}`);

describe("the roots of the rows of a page", () => {
  let main: HTMLElement;
  let tracker: FieldTracker;
  let targets: RowTargets;

  const track = () => {
    tracker = createFieldTracker(main);
    targets = createRowTargets(main, tracker);
  };

  const rootOf = (path: string, rowId: string) =>
    targets.rowAt(rowAddressOf({ ...PAGE, path }, rowId))?.root ?? null;

  beforeEach(() => {
    document.body.innerHTML = "";
    main = element("main");
    document.body.append(main);
  });

  afterEach(() => {
    targets.dispose();
    tracker.dispose();
  });

  describe("marked by the page", () => {
    it("are the elements that carry the attributes of a row", () => {
      const hero = element("section", "A picture alone");
      applyVisualEditingRow(hero, OWNER, "layout", "hero");
      main.append(hero);
      track();

      expect(rootOf("layout", "hero")).toBe(hero);
      expect(idsOf(targets.chainAt(hero))).toEqual(["layout:hero"]);
    });

    it("win over what the markers of the row would say", () => {
      const heading = element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"));
      const inner = element("div", heading);
      const hero = element("section", element("div", inner));
      applyVisualEditingRow(inner, OWNER, "layout", "hero");
      main.append(hero);
      track();

      expect(rootOf("layout", "hero")).toBe(inner);
    });

    it("are found again when the page marks an element after it rendered", async () => {
      const hero = element("section", "A picture alone");
      main.append(hero);
      track();
      expect(targets.chainAt(hero)).toEqual([]);

      applyVisualEditingRow(hero, OWNER, "layout", "hero");
      await flushMutations();

      expect(rootOf("layout", "hero")).toBe(hero);
    });

    it("are left alone for a row read in every locale", () => {
      const hero = element("section", "A picture alone");
      applyVisualEditingRow(hero, OWNER, "layout", "hero", { locale: "de" });
      main.append(hero);
      track();

      expect(targets.chainAt(hero)).toEqual([]);
    });

    it("are left alone inside what the overlay draws, like a row the site rendered for a placeholder", () => {
      const rendered = element("section", "A picture alone");
      applyVisualEditingRow(rendered, OWNER, "layout", "hero");
      const placeholder = element("div", rendered);
      placeholder.setAttribute(DATA_VE_LAYER_ATTR, "ghost");
      main.append(placeholder);
      track();

      expect(targets.rowsOf(rowsFieldAddressOf({ ...PAGE, path: "layout" }))).toEqual([]);
    });
  });

  describe("the field of rows the page marked around an element", () => {
    it("is the nearest element that carries the attributes of a field of rows, with its key", () => {
      const list = element("ul", element("li", "An item"));
      applyVisualEditingRows(list, OWNER, "layout.2.items", { key: "layout.grid.items" });
      const sections = element("div", list);
      applyVisualEditingRows(sections, OWNER, "layout");
      main.append(sections);
      track();

      expect(targets.rowsAround(list.firstElementChild as Element)).toEqual({
        ...PAGE,
        key: "layout.grid.items",
        path: "layout.2.items",
        root: list,
      });
      expect(targets.rowsAround(sections)).toEqual({ ...PAGE, path: "layout", root: sections });
    });

    it("is never swallowed by the root of a row of another field, though it is empty and shows nothing beside that row", () => {
      const hero = element(
        "header",
        element("h1", textOfRow("Welcome", "hero.0.title", "hero.top.title"))
      );
      const sections = element("div");
      applyVisualEditingRows(sections, OWNER, "layout");
      const page = element("div", hero, sections);
      main.append(element("div", page));
      track();

      expect(rootOf("hero", "top")).toBe(hero);
      expect(targets.rowsAround(sections)).toMatchObject({ path: "layout", root: sections });
    });

    it("is never taken as the root of the only row it holds", () => {
      const only = element(
        "section",
        element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"))
      );
      const sections = element("div", only);
      applyVisualEditingRows(sections, OWNER, "layout");
      main.append(element("div", sections));
      track();

      expect(rootOf("layout", "hero")).toBe(only);
      expect(targets.holdsRowIn(sections)).toBe(true);
      expect(targets.holdsRowIn(only)).toBe(false);
    });

    it("is none outside such an element, for the root the overlay runs on and for a field read in every locale", () => {
      const sections = element("div", "Empty");
      applyVisualEditingRows(sections, OWNER, "layout", { locale: "de" });
      applyVisualEditingRows(main, OWNER, "layout");
      const beside = element("aside", "Beside");
      main.append(sections, beside);
      track();

      expect(targets.rowsAround(sections)).toBeNull();
      expect(targets.rowsAround(beside)).toBeNull();
    });
  });

  describe("found from the markers of the texts", () => {
    it("is the outermost element that holds the markers of the row and of no other row", () => {
      const heroTitle = element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"));
      const heroLead = element("p", textOfRow("Welcome", "layout.0.lead", "layout.hero.lead"));
      const hero = element("section", element("div", heroTitle, heroLead));
      const cta = element(
        "section",
        element("p", textOfRow("Buy", "layout.1.label", "layout.cta.label"))
      );
      main.append(element("div", hero, cta));
      track();

      expect(rootOf("layout", "hero")).toBe(hero);
      expect(rootOf("layout", "cta")).toBe(cta);
    });

    it("stops below an element that holds another field of the same document", () => {
      const title = element("h1", markedText("Page", { ...PAGE, path: "title" }));
      const hero = element(
        "section",
        element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"))
      );
      main.append(element("div", title, hero));
      track();

      expect(rootOf("layout", "hero")).toBe(hero);
    });

    it("keeps to the texts of the row when the section also shows a text of another document", () => {
      const heading = element("h2", textOfRow("Posts", "layout.0.title", "layout.posts.title"));
      const header = element("header", heading);
      const related = element(
        "article",
        markedText("A post", {
          collectionSlug: "posts",
          docId: "3",
          kind: "collection",
          path: "title",
        })
      );
      const posts = element("section", header, element("div", related));
      main.append(posts);
      track();

      expect(rootOf("layout", "posts")).toBe(header);
    });

    it("holds the text of another document that sits between the texts of the row", () => {
      const related = element(
        "article",
        markedText("A post", {
          collectionSlug: "posts",
          docId: "3",
          kind: "collection",
          path: "title",
        })
      );
      const posts = element(
        "section",
        element("h2", textOfRow("Posts", "layout.0.title", "layout.posts.title")),
        related,
        element("p", textOfRow("More", "layout.0.more", "layout.posts.more"))
      );
      main.append(posts);
      track();

      expect(rootOf("layout", "posts")).toBe(posts);
    });

    it("never grows over the header of another document and a section without a marker beside it", () => {
      const header = element("header", markedText("Site", { ...HEADER, path: "title" }));
      const hero = element("section", textOfRow("Hello", "layout.0.title", "layout.hero.title"));
      const picture = element("section", element("img"));
      main.append(element("div", header, element("div", hero, picture)));
      track();

      expect(rootOf("layout", "hero")).toBe(hero);
    });

    it("stops below an element that shows anything else, a text or a picture no field marks", () => {
      const heading = element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"));
      const withText = element("div", heading);
      main.append(element("section", withText, element("p", "Not from a field")));
      const lead = element("p", textOfRow("Buy", "layout.1.label", "layout.cta.label"));
      const withPicture = element("div", lead);
      main.append(element("section", withPicture, element("figure", element("img"))));
      track();

      expect(rootOf("layout", "hero")).toBe(withText);
      expect(rootOf("layout", "cta")).toBe(withPicture);
    });

    it("grows through wrappers that show nothing else, past empty elements, styles and scripts", () => {
      const heading = element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"));
      const inner = element("div", heading, element("span"));
      const hero = element("section", element("style", ".hero{}"), inner, element("script", "1"));
      main.append(hero, element("section", "Another"));
      track();

      expect(rootOf("layout", "hero")).toBe(hero);
    });

    it("never takes the root the overlay runs on", () => {
      const heading = element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"));
      const wrapper = element("div", element("section", heading));
      main.append(wrapper);
      track();

      expect(rootOf("layout", "hero")).toBe(wrapper);
    });

    it("finds nothing for a row whose markers share their element with another row", () => {
      const list = element(
        "p",
        textOfRow("One", "tags.0.label", "tags.a.label"),
        textOfRow("Two", "tags.1.label", "tags.b.label")
      );
      main.append(list);
      track();

      expect(rootOf("tags", "a")).toBeNull();
      expect(rootOf("tags", "b")).toBeNull();
    });

    it("finds nothing for rows whose elements interleave without a wrapper of their own", () => {
      const terms = element(
        "dl",
        element("dt", textOfRow("Term", "faq.0.question", "faq.a.question")),
        element("dt", textOfRow("Other", "faq.1.question", "faq.b.question")),
        element("dd", textOfRow("Answer", "faq.0.answer", "faq.a.answer")),
        element("dd", textOfRow("Reply", "faq.1.answer", "faq.b.answer"))
      );
      main.append(terms);
      track();

      expect(rootOf("faq", "a")).toBeNull();
      expect(rootOf("faq", "b")).toBeNull();
    });

    it("finds nothing for a text without the ids of its rows", () => {
      const hero = element(
        "section",
        element("h2", markedText("Hello", { ...PAGE, path: "layout.0.title" }))
      );
      main.append(hero, element("section", "Another"));
      track();

      expect(targets.chainAt(hero)).toEqual([]);
    });

    it("keeps apart the rows of two documents that share a path", () => {
      const pageItem = element("li", textOfRow("Docs", "navItems.0.label", "navItems.a.label"));
      const headerItem = element(
        "li",
        textOfRow("Home", "navItems.0.label", "navItems.a.label", HEADER)
      );
      main.append(element("ul", pageItem), element("ul", headerItem));
      track();

      expect(targets.chainAt(pageItem).map(({ collectionSlug }) => collectionSlug)).toEqual([
        "pages",
      ]);
      expect(targets.chainAt(headerItem).map(({ collectionSlug }) => collectionSlug)).toEqual([
        "header",
      ]);
    });

    it("stops below the marked root of another row of the same field", () => {
      const picture = element("section", "A picture alone");
      applyVisualEditingRow(picture, OWNER, "layout", "picture");
      const hero = element(
        "section",
        element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"))
      );
      main.append(element("div", hero, picture));
      track();

      expect(rootOf("layout", "hero")).toBe(hero);
    });

    it("moves with the page when a row is rendered again", async () => {
      const hero = element(
        "section",
        element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"))
      );
      const cta = element(
        "section",
        element("p", textOfRow("Buy", "layout.1.label", "layout.cta.label"))
      );
      main.append(hero, cta);
      track();
      let changes = 0;
      targets.onChange(() => {
        changes += 1;
      });

      const added = element(
        "section",
        element("p", textOfRow("New", "layout.2.label", "layout.added.label"))
      );
      main.append(added);
      hero.remove();
      await flushMutations();

      expect(changes).toBeGreaterThan(0);
      expect(rootOf("layout", "added")).toBe(added);
      expect(rootOf("layout", "hero")).toBeNull();
    });
  });

  describe("of rows inside rows", () => {
    const nestedPage = () => {
      const first = element(
        "li",
        textOfRow("One", "layout.0.items.0.label", "layout.grid.items.a.label")
      );
      const second = element(
        "li",
        textOfRow("Two", "layout.0.items.1.label", "layout.grid.items.b.label")
      );
      const grid = element(
        "section",
        element("h2", textOfRow("Grid", "layout.0.title", "layout.grid.title")),
        element("ul", first, second)
      );
      const cta = element(
        "section",
        element("p", textOfRow("Buy", "layout.1.label", "layout.cta.label"))
      );
      main.append(grid, cta);
      return { cta, first, grid, second };
    };

    it("gives each row of the inner field a root inside the root of its parent row", () => {
      const { first, grid, second } = nestedPage();
      track();

      expect(rootOf("layout.0.items", "a")).toBe(first);
      expect(rootOf("layout.0.items", "b")).toBe(second);
      expect(rootOf("layout", "grid")).toBe(grid);
    });

    it("lists the rows around an element from the innermost one outwards", () => {
      const { first } = nestedPage();
      track();

      expect(idsOf(targets.chainAt(first.firstChild?.parentElement as Element))).toEqual([
        "layout.0.items:a",
        "layout:grid",
      ]);
    });

    it("keeps a row found from its markers inside the root the page marked for its parent", () => {
      const only = element(
        "li",
        textOfRow("One", "layout.0.items.0.label", "layout.grid.items.a.label")
      );
      const list = element("ul", only);
      const grid = element("section", list);
      applyVisualEditingRow(grid, OWNER, "layout", "grid");
      main.append(grid);
      track();

      expect(rootOf("layout.0.items", "a")).toBe(list);
      expect(idsOf(targets.chainAt(only))).toEqual(["layout.0.items:a", "layout:grid"]);
    });
  });
});
