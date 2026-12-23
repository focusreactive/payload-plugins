import type { SchemaField } from "../../../types.js";

const HIDDEN = "hidden from this person";

const MAX_LISTED = 20;

const innerOf = (field: SchemaField): Array<[prefix: string, fields: SchemaField[]]> => [
  ...(field.fields ? [["", field.fields] as [string, SchemaField[]]] : []),
  ...[...(field.blocks ?? []), ...(field.inlineBlocks ?? [])].map(
    (block): [string, SchemaField[]] => [`[${block.slug}]`, block.fields]
  ),
];

/** The paths of the fields whose value the person cannot see. */
export function hiddenPaths(fields: SchemaField[], prefix = ""): string[] {
  return fields.flatMap((field) => {
    const path = `${prefix}${field.name}`;

    return field.hidden
      ? [path]
      : innerOf(field).flatMap(([row, inner]) => hiddenPaths(inner, `${path}${row}.`));
  });
}

/** Whether a path of names, such as "<group>.<field>", leads to a hidden value. */
export const isHidden = (hidden: string[], path: string): boolean =>
  hidden.some((entry) => path === entry || path.startsWith(`${entry}.`));

/** What a read says about them: without it a hidden value reads as an empty one. */
export const hiddenNote = (paths: string[]): object =>
  paths.length
    ? {
        hiddenFields: paths.slice(0, MAX_LISTED),
        hiddenNote: `The values of ${paths.length > MAX_LISTED ? `these fields and of ${paths.length - MAX_LISTED} more` : "these fields"} are ${HIDDEN} by the access rules of the site. Do not call them empty, and do not write them.`,
      }
    : {};

/** What a copy says about them: Payload does not give their values to the person. */
export const notCopiedNote = (fields: SchemaField[]): object => {
  const paths = hiddenPaths(fields);

  return paths.length
    ? {
        notCopied: paths.slice(0, MAX_LISTED),
        notCopiedNote: `The values of these fields are ${HIDDEN}, so the copy does not have them.`,
      }
    : {};
};

export const HIDDEN_VALUE = `(${HIDDEN} by the access rules of the site)`;
