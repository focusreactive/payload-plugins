import { checkSegments } from "../../../kernel/lexical/checkSegments.js";
import {
  type CallPolicy,
  mergeAnswers,
  type ParsedCallBudget,
  planCalls,
  readCallBudget,
  runCalls,
  UNLIMITED_CALL_BUDGET,
  weigh,
} from "../../model/index.js";
import { isFailureCode, TranslationFailed } from "./TranslationFailed.js";
import { isObject } from "../../../kernel/utils/isObject.js";
import { readFailureReason } from "../../../errors/failureReason.js";
import type { PipelineContext, PipelineStage, SettledAnswer } from "../../types/index.js";
import type { TranslationTarget } from "../../../../traversal/index.js";
import type {
  TranslatableValue,
  TranslatedValue,
  TranslationProvider,
  TranslationRequest,
} from "../../../domain/translation-providers/index.js";

const alreadyNamesItsReason = (thrown: unknown): boolean =>
  thrown instanceof Error && readFailureReason(thrown.message) !== null;

function asUserFacingFailure(thrown: unknown): unknown {
  if (alreadyNamesItsReason(thrown)) return thrown;
  if (!isObject(thrown)) return thrown;

  const { code } = thrown;
  return isFailureCode(code) ? new TranslationFailed(code, thrown) : thrown;
}

function translationRequest(ctx: PipelineContext): TranslationRequest {
  return { sourceLng: ctx.sourceLng, targetLng: ctx.targetLng, document: ctx.document };
}

/**
 * Judged against the target the walk recorded, never `ctx.textMap`: the provider is handed a
 * shallow copy and nothing stops it writing through.
 */
function settleTarget(
  target: TranslationTarget,
  answer: TranslatedValue | undefined
): SettledAnswer {
  if (answer === undefined) {
    return { kind: "failed", failure: { code: "not-answered" } };
  }

  if (answer.kind === "failed") {
    return { kind: "failed", failure: { code: answer.code, message: answer.message } };
  }

  if (target.kind === "text") {
    return answer.kind === "text"
      ? { kind: "text", text: answer.text }
      : { kind: "failed", failure: { code: "wrong-kind" } };
  }

  if (answer.kind !== "segments") {
    return { kind: "failed", failure: { code: "wrong-kind" } };
  }

  const checked = checkSegments(answer.segments, target.pieces);
  return checked.ok
    ? { kind: "segments", segments: checked.segments }
    : { kind: "failed", failure: { code: checked.reason } };
}

/** A caller that may not split is planned against no budget at all, so no provider can split it. */
const budgetFor = (policy: CallPolicy, provider: TranslationProvider): ParsedCallBudget =>
  policy.mode === "split" ? readCallBudget(provider.callBudget) : UNLIMITED_CALL_BUDGET;

const handsFor = (policy: CallPolicy): number => (policy.mode === "split" ? policy.concurrency : 1);

const count = (n: number): string => n.toLocaleString("en-US");
const entryCount = (n: number): string => `${count(n)} ${n === 1 ? "entry" : "entries"}`;

/**
 * The verdict for a value no boundary could divide. It is never sent, so no provider ever answers
 * it, and the ordinary settling would call that "not answered" — which blames the provider for a
 * value it was never shown.
 */
function tooLargeToSend(
  oversized: readonly number[],
  values: Readonly<Record<number, TranslatableValue>>,
  budget: ParsedCallBudget
): Record<number, SettledAnswer> {
  const settled: Record<number, SettledAnswer> = {};
  for (const index of oversized) {
    // The index comes from the planner's answer, not from this map; the type system checks neither.
    const value = values[index];
    if (value === undefined) continue;
    const { characters, entries } = weigh(value);
    settled[index] = {
      kind: "failed",
      failure: {
        code: "too-long",
        message: `this value holds ${count(characters)} characters in ${entryCount(entries)}; one call takes at most ${count(budget.maxCharacters)} characters and ${entryCount(budget.maxEntries)}, and this value could not be divided to fit`,
      },
    };
  }
  return settled;
}

export class TranslationStage implements PipelineStage {
  private readonly provider: TranslationProvider;
  private readonly policy: CallPolicy;

  constructor(provider: TranslationProvider, policy: CallPolicy) {
    this.provider = provider;
    this.policy = policy;
  }

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    if (!ctx.textMap || Object.keys(ctx.textMap).length === 0) {
      return ctx;
    }

    const request = translationRequest(ctx);
    const budget = budgetFor(this.policy, this.provider);
    const plan = planCalls({
      values: ctx.textMap,
      addresses: ctx.sentAddresses ?? [],
      budget,
      sourceLng: ctx.sourceLng,
    });

    const ran = await runCalls({
      plan,
      concurrency: handsFor(this.policy),
      translate: (input) => this.provider.translate(input, request),
    }).catch((thrown: unknown): never => {
      throw asUserFacingFailure(thrown);
    });

    const answers = mergeAnswers(plan, ran.outputs);
    if (Object.keys(answers).length === 0 && ran.emptyReply !== undefined) {
      throw asUserFacingFailure(ran.emptyReply);
    }

    const settled = tooLargeToSend(plan.oversized, ctx.textMap, budget);
    for (const [index, target] of (ctx.collected?.targets ?? []).entries()) {
      settled[index] ??= settleTarget(target, answers[index]);
    }

    return { ...ctx, answers: settled };
  }
}
