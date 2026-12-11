import {
  type FieldWalkStart,
  isFieldWalkStart,
} from "../../core/domain/content-projection/fieldWalkStart.js";
import {
  isLocalizedFieldLike,
  isTranslatableLeaf,
} from "../../core/domain/content-projection/translatableLeaf.js";
import { isFieldExcludedFromTranslation } from "../../core/domain/field-config/index.js";
import type { BlockLike, FieldLike } from "../../core/kernel/field-traversal/index.js";
import { isEmpty } from "../../core/kernel/utils/isEmpty.js";
import type { ContentCrossing } from "../contentCrossing.js";
import type { EmbedResolver } from "../embedCrossing.js";
import type { Crossing, Language, TextLeaf, TextUnit } from "../../traversal/index.js";
import type { PayloadFieldsCursor, ReportUnknownEmbed } from "./PayloadFields.types.js";
import { stepOf } from "./payloadFieldsStep.js";

export const PAYLOAD_FIELDS_ID = "payload-fields";

type PayloadFieldsConfig = {
  crossings?: readonly ContentCrossing[];
  blocks?: readonly BlockLike[];
  onUnknownEmbed?: ReportUnknownEmbed;
};

const isOfferable = (field: FieldLike): boolean => {
  return isLocalizedFieldLike(field) && !isFieldExcludedFromTranslation(field);
};

const definitionsOf = (blocks: readonly BlockLike[]): Map<string, FieldLike[]> => {
  return new Map(blocks.map((block) => [block.slug, block.fields]));
};

export function payloadFieldsLanguage(
  config: PayloadFieldsConfig = {}
): Language<FieldLike, PayloadFieldsCursor> {
  const crossings = config.crossings ?? [];
  const blocks = definitionsOf(config.blocks ?? []);

  const resolveEmbed: EmbedResolver = ({ name, data }) => {
    const fields = blocks.get(name);
    if (fields === undefined) {
      config.onUnknownEmbed?.(name);
      return null;
    }
    const context: FieldWalkStart = { fields, data, source: data };
    return { languageId: PAYLOAD_FIELDS_ID, context };
  };

  return {
    id: PAYLOAD_FIELDS_ID,

    enter({ context }) {
      if (!isFieldWalkStart(context)) return null;
      const { fields, data, source } = context;
      return { nodes: fields, cursor: { data, source } };
    },

    step: stepOf,

    selects: isTranslatableLeaf,

    isEmpty,

    textUnits: (leaf: TextLeaf): TextUnit[] => {
      const { value, slot } = leaf;
      if (typeof value !== "string" || slot === undefined) return [];
      return [
        { kind: "text", text: value, resolve: (translated) => [{ slot, value: translated }] },
      ];
    },

    boundary(field, cursor, value): Crossing | null {
      const { name } = field;
      if (name === undefined || !isOfferable(field)) return null;

      for (const crossing of crossings) {
        const opened = crossing.open({ value, embed: resolveEmbed });
        if (opened === null) continue;

        const { languageId } = crossing;
        const { context } = opened;
        if (opened.workingCopy === undefined) return { languageId, context };
        return {
          languageId,
          context,
          placement: { slot: { holder: cursor.data, key: name }, value: opened.workingCopy },
        };
      }
      return null;
    },
  };
}
