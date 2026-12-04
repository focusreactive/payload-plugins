import { isObject } from "../../kernel/utils/isObject.js";
import type {
  TranslationInput,
  TranslationOutput,
} from "../../domain/translation-providers/index.js";
import type { CallPlan, PlannedCall } from "./CallPlan.js";

export type RunCallsArgs = {
  readonly plan: CallPlan;
  readonly concurrency: number;
  readonly translate: (input: TranslationInput) => Promise<TranslationOutput>;
};

export type RunCallsResult = {
  /** One slot per planned call, in plan order; `undefined` where the reply assembled nothing. */
  readonly outputs: readonly (TranslationOutput | undefined)[];
  /** The first reply that assembled nothing, held for the run-level verdict. */
  readonly emptyReply: unknown;
};

/** Keys are positions within the call: once a value can be cut, two pieces may share an index. */
export function callInput(call: PlannedCall): TranslationInput {
  const input: Record<number, TranslationInput[number]> = {};
  for (const [position, piece] of call.values.entries()) input[position] = piece.value;
  return input;
}

/**
 * A reply that parsed and carried nothing is a content outcome, not a failed call. While a run was
 * one call the two were the same statement; they stop being the same once a run is several.
 */
const assembledNothing = (thrown: unknown): boolean =>
  isObject(thrown) && thrown.code === "key-set-mismatch";

/**
 * Runs the planned calls, at most `concurrency` at once.
 *
 * The first real failure stops further launches and is rethrown — but only after every call already
 * in flight has settled, so no provider call is left running against a document nobody will write.
 */
export async function runCalls(args: RunCallsArgs): Promise<RunCallsResult> {
  const { plan, concurrency, translate } = args;
  const outputs: (TranslationOutput | undefined)[] = plan.calls.map(() => undefined);

  /** Held rather than thrown: the raise waits for every call in flight, and doubles as the stop flag. */
  let raiseFailure: (() => never) | undefined;
  let emptyReply: unknown;
  let next = 0;

  const worker = async (): Promise<void> => {
    while (raiseFailure === undefined) {
      const at = next;
      next += 1;
      const call = plan.calls[at];
      if (call === undefined) return;

      try {
        outputs[at] = await translate(callInput(call));
      } catch (thrown) {
        if (!assembledNothing(thrown)) {
          raiseFailure ??= () => {
            throw thrown;
          };
          return;
        }
        emptyReply ??= thrown;
      }
    }
  };

  const asked = Number.isFinite(concurrency) ? Math.max(Math.floor(concurrency), 1) : 1;
  const hands = Math.min(asked, plan.calls.length);
  await Promise.all(Array.from({ length: hands }, () => worker()));

  if (raiseFailure) raiseFailure();
  return { outputs, emptyReply };
}
