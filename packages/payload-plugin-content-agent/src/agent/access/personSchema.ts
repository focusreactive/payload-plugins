import type { Block, Field } from "payload";
import { editorConfigOf, rememberEditorConfig } from "../../schema/editorNodes.js";
import { embeddedBlocksOf } from "../../schema/introspectFields.js";
import type { SchemaContext, SchemaField } from "../../types.js";
import type { Closed } from "./rules.js";
import { blockTypesOf, fieldRule, isNamed, layoutFields } from "./entities.js";
import type { AccessEntity, BlocksBySlug, FieldRule } from "./entities.js";

export type SchemaPurpose = "all" | "updates" | "reads";

interface MarkContext {
  blocksBySlug: BlocksBySlug;
  /** Whether a rule closes its field to the person in every document. */
  closes: (rule: FieldRule) => Promise<Closed>;
  /**
   * What the schema is for. The model gets the one for "all". The tools that change a stored
   * document get a field as read-only when it is closed for updates or hidden: a new value there
   * would replace one that the person does not see. The tools that only read skip a read-only
   * field, so for them a field that the person may read but not set has no mark.
   */
  purpose: SchemaPurpose;
}

type SchemaBlocks = NonNullable<SchemaField["blocks"]>;

const flatFields = (fields: Field[]): Field[] =>
  fields.flatMap((field) => {
    const layout = layoutFields(field);

    return layout ? flatFields(layout) : [field];
  });

const innerFields = (field: Field): Field[] =>
  field.type === "group" || field.type === "array" ? field.fields : [];

async function markBlocks(
  blocks: SchemaBlocks,
  types: Block[],
  context: MarkContext
): Promise<SchemaBlocks> {
  const marked = await Promise.all(
    blocks.map(async (block) => {
      const type = types.find(({ slug }) => slug === block.slug);
      const fields = type ? await markFields(block.fields, type.fields, context) : block.fields;

      return fields === block.fields ? block : { ...block, fields };
    })
  );

  return marked.every((block, index) => block === blocks[index]) ? blocks : marked;
}

async function innerMarks(
  field: SchemaField,
  source: Field,
  context: MarkContext
): Promise<Partial<SchemaField>> {
  const { blocksBySlug } = context;
  const types =
    source.type === "blocks"
      ? blockTypesOf(source, blocksBySlug)
      : source.type === "richText"
        ? embeddedBlocksOf(source, blocksBySlug)
        : [];
  const marks: Partial<SchemaField> = {};

  if (field.fields) {
    const fields = await markFields(field.fields, innerFields(source), context);

    if (fields !== field.fields) marks.fields = fields;
  }

  for (const key of ["blocks", "inlineBlocks"] as const) {
    const blocks = field[key];
    const marked = blocks && (await markBlocks(blocks, types, context));

    if (marked !== blocks) marks[key] = marked;
  }

  return marks;
}

async function ownMarks(
  source: Field,
  { closes, purpose }: MarkContext
): Promise<Partial<SchemaField>> {
  const forUpdates = purpose === "updates";

  const closed = async (operation: "read" | "create" | "update") => {
    const rule = fieldRule(source, operation);
    const forWhom = rule ? await closes(rule) : null;

    // A field that nobody may set, such as one that a hook fills, is no limit of this person. The
    // schema that an admin gets stays the same, and a write of the field is refused.
    return (
      forWhom === "person" || (forWhom === "everybody" && (forUpdates || operation === "read"))
    );
  };

  const read = await closed("read");

  if (purpose === "reads") return read ? { hidden: true } : {};
  const [create, update] = await Promise.all([closed("create"), closed("update")]);

  return {
    ...(read ? { hidden: true } : {}),
    ...((update && create) || (forUpdates && (update || read)) ? { readOnly: true } : {}),
    ...(update && !create ? { closedFor: "update" as const } : {}),
    ...(create && !update ? { closedFor: "create" as const } : {}),
  };
}

async function markFields(
  fields: SchemaField[],
  sources: Field[],
  context: MarkContext
): Promise<SchemaField[]> {
  const byName = new Map(
    flatFields(sources)
      .filter(isNamed)
      .map((source) => [source.name, source])
  );
  const marked = await Promise.all(
    fields.map(async (field) => {
      const source = byName.get(field.name);

      if (!source) return field;
      const marks = {
        ...(await ownMarks(source, context)),
        ...(await innerMarks(field, source, context)),
      };

      if (!Object.keys(marks).length) return field;
      const copy: SchemaField = { ...field, ...marks };

      rememberEditorConfig(copy, editorConfigOf(field));

      return copy;
    })
  );

  return marked.every((field, index) => field === fields[index]) ? fields : marked;
}

/** The schema with a mark on each field that the rules of the site close to the person. */
export async function markClosedFields(
  schema: SchemaContext,
  entityOf: (target: { collection?: string; global?: string }) => AccessEntity | undefined,
  context: MarkContext
): Promise<SchemaContext> {
  const markEntry = async <Entry extends { fields: SchemaField[] }>(
    entry: Entry,
    entity: AccessEntity | undefined
  ): Promise<Entry> => {
    if (!entity || !(entity.readRules || entity.createRules || entity.updateRules)) return entry;
    const fields = await markFields(entry.fields, entity.config.fields, context);

    return fields === entry.fields ? entry : { ...entry, fields };
  };

  const [collections, globals] = await Promise.all([
    Promise.all(
      schema.collections.map((entry) => markEntry(entry, entityOf({ collection: entry.slug })))
    ),
    Promise.all(schema.globals.map((entry) => markEntry(entry, entityOf({ global: entry.slug })))),
  ]);

  return { ...schema, collections, globals };
}
