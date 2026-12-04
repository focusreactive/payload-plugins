import type { Field } from "payload";

import { ROW_LINK_FIELD } from "../../../core/domain/row-pairing/index.js";
import {
  type BlockLike,
  type FieldLike,
  walkSchema,
} from "../../../core/kernel/field-traversal/index.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import { isMarkedByPlugin, PLUGIN_FIELD_MARK } from "../plugin-config/index.js";
import { RowLinkClashError } from "./errors/RowLinkClashError.js";

type Named = { name?: string; custom?: Record<string, unknown> };

const SEPARATORS = new Set(["_", "-", " "]);

const columnKey = (name: string): string => {
  return [...name.toLowerCase()].filter((char) => !SEPARATORS.has(char)).join("");
};

const LINK_COLUMN = columnKey(ROW_LINK_FIELD);

const isTheLink = (field: Named): boolean => {
  return field.name === ROW_LINK_FIELD && isMarkedByPlugin(field);
};

const sharesTheLinkColumn = (field: Named): boolean => {
  return field.name !== undefined && columnKey(field.name) === LINK_COLUMN && !isTheLink(field);
};

const rowLinkField = (): Field => {
  return {
    name: ROW_LINK_FIELD,
    type: "text",
    admin: { hidden: true },
    hooks: { beforeDuplicate: [() => null] },
    custom: { [PLUGIN_FIELD_MARK]: true },
  };
};

const keyOf = (path: readonly string[]): string => {
  return path.join(".");
};

function linkRows(collection: string, fields: FieldLike[], blocks: readonly BlockLike[]): void {
  const definitions = new Map(blocks.map((block) => [block.slug, block]));
  const perLocale = new Set<string>();
  const linkedRows = new Set<string>();

  walkSchema(fields, {
    blocksOf: (field) => {
      return (field.blockReferences ?? field.blocks ?? []).flatMap((block) => {
        if (typeof block !== "string") return [block];
        const definition = definitions.get(block);
        return definition ? [definition] : [];
      });
    },
    visit: (node) => {
      const parent = keyOf(node.path.slice(0, -1));
      const here = keyOf(node.path);
      const inherited = perLocale.has(parent);
      switch (node.kind) {
        case "group":
        case "list":
        case "leaf":
          if (linkedRows.has(parent) && sharesTheLinkColumn(node.field)) {
            throw new RowLinkClashError(collection, node.name, ROW_LINK_FIELD);
          }
          if (node.kind !== "leaf" && (inherited || node.field.localized === true)) {
            perLocale.add(here);
          }
          return;
        case "tab":
          if (linkedRows.has(parent) && sharesTheLinkColumn(node.tab)) {
            throw new RowLinkClashError(collection, node.name, ROW_LINK_FIELD);
          }
          if (inherited || node.tab.localized === true) perLocale.add(here);
          return;
        case "element": {
          if (!inherited) return;
          perLocale.add(here);
          linkedRows.add(here);
          const row = node.block?.fields ?? node.field.fields ?? [];
          if (!row.some(isTheLink)) row.push(rowLinkField());
          return;
        }
        default: {
          const exhaustive: never = node;
          return exhaustive;
        }
      }
    },
  });
}

export const configureRowLinks = (managed: ReadonlySet<string>): ConfigModifier => {
  return (config) => {
    for (const collection of config.collections ?? []) {
      if (managed.has(collection.slug)) {
        linkRows(collection.slug, collection.fields, config.blocks ?? []);
      }
    }
    return config;
  };
};
