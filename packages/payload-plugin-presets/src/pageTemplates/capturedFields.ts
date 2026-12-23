import type { Block, BlocksField, Field } from "payload";

import type { CapturedField } from "./types";

interface Position {
  segments: string[];
  localizedAt: number | null;
}

interface Container {
  name?: string;
  localized?: boolean;
  fields: Field[];
}

const slugOf = (block: Block | string): string => (typeof block === "string" ? block : block.slug);

const blockSlugsOf = (field: BlocksField): string[] =>
  (field.blockReferences ?? field.blocks).map(slugOf);

const enter = (
  position: Position,
  name: string,
  localized: boolean | undefined,
  localization: boolean
): Position => ({
  segments: [...position.segments, name],
  localizedAt:
    position.localizedAt === null && localization && localized === true
      ? position.segments.length
      : position.localizedAt,
});

export const containersOf = (field: Field): Container[] => {
  switch (field.type) {
    case "row":
    case "collapsible":
      return [{ fields: field.fields }];
    case "tabs":
      return field.tabs.map((tab) =>
        "name" in tab && tab.name
          ? { name: tab.name, localized: tab.localized, fields: tab.fields }
          : { fields: tab.fields }
      );
    case "group":
      return "name" in field && field.name
        ? [{ name: field.name, localized: field.localized, fields: field.fields }]
        : [{ fields: field.fields }];
    default:
      return [];
  }
};

const capturedWithin = (
  fields: readonly Field[],
  position: Position,
  localization: boolean
): CapturedField[] =>
  fields.flatMap((field) => {
    if (field.type === "blocks") {
      const { segments, localizedAt } = enter(position, field.name, field.localized, localization);
      return [{ path: segments.join("."), localizedAt, blockSlugs: blockSlugsOf(field) }];
    }
    return containersOf(field).flatMap(({ name, localized, fields: inner }) =>
      capturedWithin(
        inner,
        name ? enter(position, name, localized, localization) : position,
        localization
      )
    );
  });

export const capturedFieldsOf = (
  fields: readonly Field[],
  localization: boolean
): CapturedField[] => capturedWithin(fields, { segments: [], localizedAt: null }, localization);
