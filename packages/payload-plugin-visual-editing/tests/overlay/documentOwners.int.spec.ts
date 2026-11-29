import { afterEach, describe, expect, it } from "vitest";

import type { OwnerOptions } from "../../src/client/documents/owners";
import type { VeDocument, VeDocumentInfo } from "../../src/shared/protocol";

import { createOwners } from "../../src/client/documents/owners";
import { createEditBadge } from "../../src/client/overlay/editBadge";
import { DATA_VE_OWNER_ATTR } from "../../src/client/overlay/constants";

const PAGE = { collectionSlug: "pages", docId: "1", kind: "collection" } as const;
const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
const FOOTER = { collectionSlug: "footer", kind: "global" } as const;

const INFOS: VeDocumentInfo[] = [
  { ...PAGE, inline: "inline", label: "Page", title: "Home" },
  { ...HEADER, inline: "inline", label: "Header", title: "Main nav" },
  { ...FOOTER, inline: "admin", label: "Footer", reason: "no-drafts" },
];

const infoOf = (document: VeDocument) =>
  INFOS.find(
    (info) => info.collectionSlug === document.collectionSlug && info.docId === document.docId
  );

const ownerOfWith = (options: OwnerOptions = {}, documentOfTheForm: VeDocument | null = PAGE) =>
  createOwners({ documentOfTheForm: () => documentOfTheForm, getOptions: () => options, infoOf })
    .ownerOf;

describe("the document a badge names", () => {
  it("is every document but the one of the open form, by its label and title", () => {
    const ownerOf = ownerOfWith();

    expect(ownerOf(PAGE)).toBeNull();
    expect(ownerOf(HEADER)).toBe("Header · Main nav");
    expect(ownerOf(FOOTER)).toBe("Footer");
  });

  it("is the document the page names when no form is open", () => {
    const ownerOf = ownerOfWith({ document: { collection: "header", id: 3 } }, null);

    expect(ownerOf(HEADER)).toBeNull();
    expect(ownerOf(PAGE)).toBe("Page · Home");
  });

  it("is a global the page names when no form is open", () => {
    expect(ownerOfWith({ document: { global: "footer" } }, null)(FOOTER)).toBeNull();
  });

  it("is every document when no form is open and the page names none", () => {
    expect(ownerOfWith({}, null)(PAGE)).toBe("Page · Home");
  });

  it("is every document, the open one too, with documentBadge all", () => {
    expect(ownerOfWith({ documentBadge: "all" })(PAGE)).toBe("Page · Home");
  });

  it("is none with documentBadge none", () => {
    expect(ownerOfWith({ documentBadge: "none" })(HEADER)).toBeNull();
  });

  it("is named as documentLabel names it, which may name none", () => {
    const ownerOf = ownerOfWith({
      documentLabel: ({ collectionSlug, label }) => (collectionSlug === "footer" ? null : label),
    });

    expect(ownerOf(HEADER)).toBe("Header");
    expect(ownerOf(FOOTER)).toBeNull();
  });

  it("is none for a document the page knows nothing of yet", () => {
    expect(ownerOfWith()({ ...HEADER, docId: "4" })).toBeNull();
  });
});

describe("the owner on the badge", () => {
  let badge: ReturnType<typeof createEditBadge> | null = null;

  afterEach(() => {
    badge?.dispose();
    badge = null;
  });

  const shownOwner = () =>
    badge?.labelElement.querySelector<HTMLElement>(`[${DATA_VE_OWNER_ATTR}]`);

  const show = (owned: VeDocument) => {
    badge = createEditBadge((shown) =>
      shown.collectionSlug === "header" ? "Header · Main nav" : null
    );
    const target = document.createElement("p");
    document.body.append(target);
    badge.show(target, { clickHandler: () => undefined, document: owned, href: "/admin" });
  };

  it("names the document of the target before Edit", () => {
    show(HEADER);

    expect(shownOwner()?.textContent).toBe("Header · Main nav");
    expect(shownOwner()?.style.display).not.toBe("none");
    expect(badge?.labelElement.textContent).toBe("Header · Main navEdit");
  });

  it("is hidden for a document it names none of", () => {
    show(PAGE);

    expect(shownOwner()?.style.display).toBe("none");
    expect(badge?.labelElement.textContent).toBe("Edit");
  });
});
