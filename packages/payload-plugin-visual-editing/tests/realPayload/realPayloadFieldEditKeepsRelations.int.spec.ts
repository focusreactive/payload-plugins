import type { CollectionConfig, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { VE_FIELD_EDIT_PATH } from "../../src/shared/protocol";
import { withoutMarker } from "../../src/shared/stegaText";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

type Related = { relationTo: string; value: number | string } | null | undefined;

type NavItem = {
  id: string;
  label?: string;
  authors?: (number | string)[] | null;
  tags?: string[] | null;
  link?: { reference?: Related };
};

const EITHER = ["authors", "plainAuthors"];

const navItems = {
  name: "navItems",
  type: "array",
  fields: [
    { name: "label", type: "text" },
    {
      name: "link",
      type: "group",
      fields: [{ name: "reference", type: "relationship", relationTo: EITHER }],
    },
    { name: "authors", type: "relationship", hasMany: true, relationTo: "authors" },
    { name: "tags", type: "text", hasMany: true },
  ],
} as const;

const menus: CollectionConfig = {
  slug: "menus",
  fields: [navItems as never],
  versions: { drafts: true },
};

const autosavedMenus: CollectionConfig = {
  slug: "autosavedMenus",
  fields: [navItems as never],
  versions: { drafts: { autosave: true } },
};

describe("a text of a row saved without a form", () => {
  {
    let collection = "menus";
    let payload: Payload;
    let editor: Headers;
    let menuId: string;
    let authorId: number | string;

    const saveLabel = async (rowId: string, value: string) => {
      const endpoint = payload.config.endpoints.find(({ path }) => path === VE_FIELD_EDIT_PATH);
      const { user } = await payload.auth({ headers: editor });
      const sent = new Headers(editor);
      sent.set("Content-Type", "application/json");
      const req = await createLocalReq(
        { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
        payload
      );
      const body = {
        collectionSlug: collection,
        docId: menuId,
        key: `navItems.${rowId}.label`,
        kind: "collection",
        locale: "en",
        value,
      };
      withBody(req, JSON.stringify(body));
      return ((await endpoint!.handler(req)) as Response).status;
    };

    const draft = async (): Promise<NavItem[]> => {
      const menu = await payload.findByID({
        collection: collection as never,
        depth: 0,
        draft: true,
        id: menuId,
      });
      return (menu as unknown as { navItems: NavItem[] }).navItems;
    };

    const heldBy = (items: readonly NavItem[]) =>
      items.map(({ authors, id, label, link, tags }) => ({
        authors: authors ?? [],
        id,
        label: withoutMarker(label ?? ""),
        reference: link?.reference
          ? { relationTo: link.reference.relationTo, value: link.reference.value }
          : null,
        tags: tags ?? [],
      }));

    beforeAll(async () => {
      payload = await startRealPayload({
        collections: [menus, autosavedMenus],
        name: "field-edit-keeps-relations",
        plugin: { inlineEditing: true, instantPreview: true },
      });
      editor = await signIn(payload, EDITOR);
      const author = await payload.create({
        collection: "authors" as never,
        data: { name: "Ada" } as never,
      });
      authorId = author.id;
    }, START_TIMEOUT_MS);

    const createMenu = async (slug: string) => {
      collection = slug;
      const menu = await payload.create({
        collection: collection as never,
        data: {
          _status: "published",
          navItems: [
            { id: "product", label: "Product" },
            {
              authors: [authorId],
              id: "features",
              label: "Features",
              link: { reference: { relationTo: "authors", value: authorId } },
              tags: ["new", "hot"],
            },
          ],
        } as never,
      });
      menuId = String(menu.id);
    };

    afterEach(async () => {
      await payload.delete({ collection: collection as never, id: menuId });
    });

    afterAll(async () => {
      await payload.db.destroy?.();
    });

    it.each(["menus", "autosavedMenus"])(
      "keeps the relationships and the lists of every row of the field, in the first draft and in the next, in %s",
      async (slug) => {
        await createMenu(slug);
        const kept = {
          authors: [authorId],
          id: "features",
          label: "Features",
          reference: { relationTo: "authors", value: authorId },
          tags: ["new", "hot"],
        };
        const empty = { authors: [], id: "product", reference: null, tags: [] };

        expect(await saveLabel("product", "Goods")).toBe(200);
        expect(heldBy(await draft())).toEqual([{ ...empty, label: "Goods" }, kept]);

        expect(await saveLabel("features", "Traits")).toBe(200);
        expect(heldBy(await draft())).toEqual([
          { ...empty, label: "Goods" },
          { ...kept, label: "Traits" },
        ]);
      }
    );
  }
});
