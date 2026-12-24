import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]): string => readFileSync(join(HERE, "..", ...parts), "utf-8");
const gate = readFileSync(
  join(HERE, "..", "..", "..", "..", "types", "TranslatorAccess.types.ts"),
  "utf-8"
);
const flat = (text: string): string => text.replace(/\s*\n\s*\*\s*/gu, " ").replace(/\s+/gu, " ");

describe("what TranslatorGate says about the panel", () => {
  const text = flat(gate);

  it.each([
    "At a route `req` is Payload's request",
    "In the panel it is a local request for the signed-in user",
    "the full principal, the headers, the payload instance, the i18n",
    'with `payloadAPI` `"local"` where a route has `"REST"`',
    "with empty route params, query and body",
    "so a control whose gate reads `req.locale` should not send one",
    "A host auth strategy runs once more per admin page that holds a guarded target, and must be safe to repeat",
  ])("says: %s", (sentence) => {
    expect(text).toContain(sentence);
  });
});

describe("what the component contract says", () => {
  it.each([
    ["TranslationComponent.interface.ts", "Checked after every module and component ran"],
    [
      "TranslationComponent.interface.ts",
      "a name that is not a listed module stops the config at boot",
    ],
    ["SerializableValue.types.ts", "use a `type` alias"],
    ["SerializableValue.types.ts", "Pass data, and let the target call a route"],
    [
      "ComponentContext.interface.ts",
      "The right of `addSlot` and `addColumn` is mandatory and is enforced by the plugin",
    ],
    [
      "ComponentContext.interface.ts",
      "the target is rendered only for a user who holds this right",
    ],
  ])("%s says: %s", (file, sentence) => {
    expect(flat(read(file))).toContain(sentence);
  });
});
