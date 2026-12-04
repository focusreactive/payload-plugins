import { isObject } from "../../kernel/utils/isObject.js";
import type {
  TranslationInput,
  TranslationOutput,
} from "../../domain/translation-providers/index.js";
import type { CallPlan, PlannedCall } from "./CallPlan.types.js";

export type RunCallsArgs = {
  readonly plan: CallPlan;
  readonly concurrency: number;
  readonly translate: (input: TranslationInput) => Promise<TranslationOutput>;
};

export type RunCallsResult = {
  readonly outputPerCall: readonly (TranslationOutput | undefined)[];
  readonly firstEmptyReply: unknown;
};

export function inputKeyedByPosition(call: PlannedCall): TranslationInput {
  const input: Record<number, TranslationInput[number]> = {};
  for (const [position, piece] of call.values.entries()) input[position] = piece.value;
  return input;
}

/**
 * `key-set-mismatch` is a reply that parsed and carried nothing: a content outcome, not a failed
 * call.
 */
const assembledNothing = (thrown: unknown): boolean => {
  return isObject(thrown) && thrown.code === "key-set-mismatch";
};

/**
 * Runs the planned calls, at most `concurrency` at once; the first real failure stops further
 * launches and is rethrown only after every call in flight has settled.
 */
export async function runCalls(args: RunCallsArgs): Promise<RunCallsResult> {
  const { plan, concurrency, translate } = args;
  const outputPerCall: (TranslationOutput | undefined)[] = plan.calls.map(() => undefined);

  let raiseFailure: (() => never) | undefined;
  let firstEmptyReply: unknown;
  let next = 0;

  const worker = async (): Promise<void> => {
    while (raiseFailure === undefined) {
      const at = next;
      next += 1;
      const call = plan.calls[at];
      if (call === undefined) return;

      try {
        outputPerCall[at] = await translate(inputKeyedByPosition(call));
      } catch (thrown) {
        if (!assembledNothing(thrown)) {
          raiseFailure ??= () => {
            throw thrown;
          };
          return;
        }
        firstEmptyReply ??= thrown;
      }
    }
  };

  const asked = Number.isFinite(concurrency) ? Math.max(Math.floor(concurrency), 1) : 1;
  const hands = Math.min(asked, plan.calls.length);
  await Promise.all(Array.from({ length: hands }, () => worker()));

  if (raiseFailure) raiseFailure();
  return { outputPerCall, firstEmptyReply };
}
