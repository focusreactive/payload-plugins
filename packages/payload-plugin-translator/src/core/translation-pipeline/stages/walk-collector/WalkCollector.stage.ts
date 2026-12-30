import { TranslatorBug } from "../../../errors/index";
import { collectTranslationTargets, type TranslationTarget } from "../../../../traversal/index";
import { walkAddress } from "../../../domain/content-projection/walkAddress";
import type { FieldWalkStart } from "../../../domain/content-projection/fieldWalkStart";
import type { IdPath } from "../../../domain/content-projection/idPath";
import type { TranslatableValue } from "../../../domain/translation-providers/index";
import type { PipelineContext, PipelineStage } from "../../types/index";

const asTranslatable = (target: TranslationTarget): TranslatableValue =>
  target.kind === "text"
    ? { kind: "text", text: target.text }
    : { kind: "segments", segments: target.pieces.map((piece) => ({ ...piece })) };

function wantedBy(ctx: PipelineContext): (address: IdPath) => boolean {
  const selected = new Set<string>(ctx.selection);
  const widened = ctx.widened ?? { everything: false, subtrees: [] };
  if (widened.everything) return () => true;
  const under = widened.subtrees.map((subtree) => `${subtree}.`);
  return (address) => selected.has(address) || under.some((prefix) => address.startsWith(prefix));
}

export class WalkCollectorStage implements PipelineStage {
  execute(ctx: PipelineContext): PipelineContext {
    if (!ctx.reconciled) {
      throw new TranslatorBug("WalkCollectorStage requires the reconciled document from stage 1");
    }

    const context: FieldWalkStart = {
      fields: ctx.schema,
      data: ctx.reconciled.data,
      source: ctx.reconciled.origin,
    };
    const isWanted = wantedBy(ctx);
    const collected = collectTranslationTargets({
      languages: ctx.languages,
      entry: { languageId: ctx.hostLanguageId, context },
      keep: ({ foldPath }) => isWanted(walkAddress(foldPath)),
    });

    const sentAddresses = collected.targets.map((target) => walkAddress(target.foldPath));
    const textMap: Record<number, TranslatableValue> = {};
    for (const [index, target] of collected.targets.entries()) {
      textMap[index] = asTranslatable(target);
    }

    return {
      ...ctx,
      collected,
      sentAddresses,
      textMap,
    };
  }
}
