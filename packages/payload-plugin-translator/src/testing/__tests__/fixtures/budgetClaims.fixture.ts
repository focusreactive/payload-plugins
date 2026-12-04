import type {
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
} from "../../../core/domain/translation-providers/index.js";
import { assertCallBudgetIsHonest } from "../../CallBudget.invariants.js";

const BUDGET = { maxCharacters: 40, maxEntries: 4 } as const;
const PROBE = { sourceLng: "en", targetLng: "de" } as const;

const echo = (input: TranslationInput): TranslationOutput => {
  const output: TranslationOutput = {};
  for (const [key, value] of Object.entries(input)) {
    output[Number(key)] =
      value.kind === "text"
        ? { kind: "text", text: value.text.toUpperCase() }
        : {
            kind: "segments",
            segments: value.segments.map((segment) => ({
              id: segment.id,
              text: (segment.text ?? "").toUpperCase(),
            })),
          };
  }
  return output;
};

const charactersIn = (input: TranslationInput): number => {
  return Object.values(input).reduce(
    (total, value) =>
      total +
      (value.kind === "text"
        ? value.text.length
        : value.segments.reduce((sum, segment) => sum + (segment.text?.length ?? 0), 0)),
    0
  );
};

const entriesIn = (input: TranslationInput): number => {
  return Object.values(input).reduce(
    (total, value) => total + (value.kind === "text" ? 1 : value.segments.length),
    0
  );
};

const providerOf = (translate: TranslationProvider["translate"]): TranslationProvider => {
  return {
    capabilities: { callBudget: BUDGET },
    translate,
  };
};

assertCallBudgetIsHonest(
  "an honest provider",
  providerOf(async (input) => echo(input)),
  PROBE
);

assertCallBudgetIsHonest(
  "a provider that breaks on the entry ceiling",
  providerOf(async (input) => {
    if (entriesIn(input) >= BUDGET.maxEntries) throw new Error("too many properties");
    return echo(input);
  }),
  PROBE
);

assertCallBudgetIsHonest(
  "a provider that breaks on the character ceiling",
  providerOf(async (input) => {
    if (charactersIn(input) >= BUDGET.maxCharacters) throw new Error("timed out");
    return echo(input);
  }),
  PROBE
);

assertCallBudgetIsHonest(
  "a provider whose reply comes back empty",
  providerOf(async () => ({})),
  PROBE
);

assertCallBudgetIsHonest(
  "a provider that answers a key nobody sent",
  providerOf(async (input) => ({ ...echo(input), 999: { kind: "text", text: "uninvited" } })),
  PROBE
);

assertCallBudgetIsHonest(
  "a provider that quietly drops all but the first value",
  providerOf(async (input) => {
    const [first] = Object.entries(input);
    return first ? echo({ [Number(first[0])]: first[1] }) : {};
  }),
  PROBE
);

/**
 * 10 characters do not divide evenly into 4 values. This provider survives only a call that reaches
 * its character ceiling exactly, so it fails if the kit loses the remainder to rounding.
 */
assertCallBudgetIsHonest(
  "a provider that needs its character ceiling reached exactly",
  {
    capabilities: { callBudget: { maxCharacters: 10, maxEntries: 4 } },
    translate: async (input) => {
      const values = Object.keys(input).length;
      if (values > 1 && charactersIn(input) !== 10) {
        throw new Error(
          `a call of ${values} values carried ${charactersIn(input)} characters, not 10`
        );
      }
      return echo(input);
    },
  },
  PROBE
);

assertCallBudgetIsHonest(
  "a provider that declares nothing",
  { translate: async (input) => echo(input) },
  PROBE
);
