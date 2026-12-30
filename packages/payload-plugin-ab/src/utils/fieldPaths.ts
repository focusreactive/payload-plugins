import type { Block, Field, Tab } from "payload";

export interface DataField {
  path: string;
  field: Field | Tab;
  /** Path of the array or blocks field whose rows hold this field. */
  rowsOf?: string;
  /** Path of the localized group or tab that holds this field. */
  localizedParent?: string;
}

interface Place extends Pick<DataField, "rowsOf" | "localizedParent"> {
  prefix: string;
  openBlocks: readonly Block[];
}

const TOP_LEVEL: Place = { prefix: "", openBlocks: [] };

const nameOf = (field: Field | Tab) => ("name" in field && field.name ? field.name : undefined);

export const dataFieldsOf = (
  fields: readonly Field[],
  sharedBlocks: readonly Block[] = [],
  place: Place = TOP_LEVEL
): DataField[] =>
  fields.flatMap((field) => {
    const { prefix, openBlocks, rowsOf, localizedParent } = place;
    const container = (holder: (Field | Tab) & { fields: Field[] }) => {
      const name = nameOf(holder);
      if (!name) return dataFieldsOf(holder.fields, sharedBlocks, place);
      const path = `${prefix}${name}`;
      const isLocalized = "localized" in holder && holder.localized;
      return [
        { path, field: holder, rowsOf, localizedParent },
        ...dataFieldsOf(holder.fields, sharedBlocks, {
          ...place,
          prefix: `${path}.`,
          localizedParent: localizedParent ?? (isLocalized ? path : undefined),
        }),
      ];
    };

    if (field.type === "tabs") return field.tabs.flatMap(container);
    if (field.type === "row" || field.type === "collapsible" || field.type === "group") {
      return container(field);
    }
    const path = `${prefix}${field.name}`;
    const own: DataField = { path, field, rowsOf, localizedParent };
    const inRows = { ...place, prefix: `${path}.`, rowsOf: rowsOf ?? path };
    if (field.type === "array") return [own, ...dataFieldsOf(field.fields, sharedBlocks, inRows)];
    if (field.type !== "blocks") return [own];
    const blocks = (field.blockReferences ?? field.blocks).flatMap((entry) =>
      typeof entry === "string" ? sharedBlocks.filter(({ slug }) => slug === entry) : [entry]
    ) as Block[];
    return [
      own,
      ...blocks
        .filter((block) => !openBlocks.includes(block))
        .flatMap((block) =>
          dataFieldsOf(block.fields, sharedBlocks, {
            ...inRows,
            prefix: `${path}.${block.slug}.`,
            openBlocks: [...openBlocks, block],
          })
        ),
    ];
  });

export const patchField = (
  fields: Field[],
  path: string,
  patch: (field: Field) => Field
): Field[] => {
  const patchInside = <T extends (Field | Tab) & { fields: Field[] }>(holder: T): T => {
    const name = nameOf(holder);
    if (!name) return { ...holder, fields: patchField(holder.fields, path, patch) };
    return path.startsWith(`${name}.`)
      ? { ...holder, fields: patchField(holder.fields, path.slice(name.length + 1), patch) }
      : holder;
  };
  return fields.map((field): Field => {
    if (nameOf(field) === path) return patch(field);
    if (field.type === "tabs") return { ...field, tabs: field.tabs.map((tab) => patchInside(tab)) };
    return field.type === "row" || field.type === "collapsible" || field.type === "group"
      ? patchInside<typeof field>(field)
      : field;
  });
};
