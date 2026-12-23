import type { Field, PayloadRequest, RichTextField } from "payload";
import { isRecord } from "../../borders.js";

type Values = Record<string, unknown>;

/** Gives the fields that a node of this type holds: a block, a link, an upload. */
type SubFields = (args: { node?: Values; req?: PayloadRequest }) => unknown;

type NodeFields = Map<string, SubFields>;

function nodeFieldsOf({ editor }: RichTextField): NodeFields | null {
  const config: unknown = isRecord(editor) ? (editor as Values).editorConfig : undefined;
  const features: unknown = isRecord(config) ? config.features : undefined;
  const found: unknown = isRecord(features) ? features.getSubFields : undefined;

  return isRecord(found) && typeof found.get === "function"
    ? (found as unknown as NodeFields)
    : null;
}

const fieldList = (value: unknown): Field[] => (Array.isArray(value) ? (value as Field[]) : []);

/** Every field that a node of this rich text can hold. */
export const richTextFields = (field: RichTextField): Field[] =>
  [...(nodeFieldsOf(field)?.values() ?? [])].flatMap((subFields) => fieldList(subFields({})));

export interface NodeRow {
  /** The type of the node and, of a block, its block type. */
  kind: string;
  id: unknown;
  values: Values;
  fields: Field[];
}

const childrenOf = ({ root, children }: Values): unknown[] => [
  ...(isRecord(root) ? [root] : []),
  ...(Array.isArray(children) ? (children as unknown[]) : []),
];

/** The nodes of a rich text value that hold fields, in the order of the text. */
export function nodeRows(field: RichTextField, value: unknown, req: PayloadRequest): NodeRow[] {
  const nodeFields = nodeFieldsOf(field);

  const rowsIn = (node: unknown): NodeRow[] => {
    if (!isRecord(node)) return [];
    const inner = childrenOf(node).flatMap(rowsIn);
    const { type, fields: values } = node;
    const subFields = typeof type === "string" ? nodeFields?.get(type) : undefined;

    if (!subFields || !isRecord(values)) return inner;

    return [
      {
        kind: `${String(type)}:${String(values.blockType ?? "")}`,
        id: node.id ?? values.id,
        values,
        fields: fieldList(subFields({ node, req })),
      },
      ...inner,
    ];
  };

  return nodeFields ? rowsIn(value) : [];
}
