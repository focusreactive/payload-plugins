import { TranslatorBug } from "../../../errors/index.js";
import { collectTranslationTargets, type TranslationTarget } from "../../../../traversal/index.js";
import { walkAddress } from "../../../domain/content-projection/walkAddress.js";
import type { FieldWalkStart } from "../../../domain/content-projection/fieldWalkStart.js";
import type { IdPath } from "../../../domain/content-projection/idPath.js";
import type { TranslatableValue } from "../../../domain/translation-providers/index.js";
import type { PipelineContext, PipelineStage } from "../../types/index.js";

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
    const walked = collectTranslationTargets({
      languages: ctx.languages,
      entry: { languageId: ctx.hostLanguageId, context },
    });

    const isWanted = wantedBy(ctx);
    const targets: TranslationTarget[] = [];
    const sentAddresses: IdPath[] = [];
    for (const target of walked.targets) {
      const address = walkAddress(target.foldPath);
      if (!isWanted(address)) continue;
      targets.push(target);
      sentAddresses.push(address);
    }

    const textMap: Record<number, TranslatableValue> = {};
    for (const [index, target] of targets.entries()) textMap[index] = asTranslatable(target);

    return {
      ...ctx,
      collected: { placements: walked.placements, targets },
      sentAddresses,
      textMap,
    };
  }
}
