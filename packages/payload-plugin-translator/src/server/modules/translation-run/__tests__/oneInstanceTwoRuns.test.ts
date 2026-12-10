import { describe, expect, it } from "vitest";

import { BUILT_IN_MODULE_NAMES } from "../../plugin-config/builtInNames.js";
import { registerBuiltIn } from "../../plugin-config/builtInRegistry.js";
import { toChainMember } from "../../plugin-config/toChainMember.js";
import type { TranslationModule } from "../../plugin-config/TranslationModule.interface.js";
import { runAfterSave, runBeforeTranslation } from "../index.js";

import { afterSave, beforeTranslation, collectingLogger } from "./fixtures/run.js";

const silent = collectingLogger();

class CountingModule implements TranslationModule {
  readonly name = "counting";
  readonly marker = "instance";
  readonly read: unknown[] = [];

  async beforeTranslation(data: { target: { targetLocale: string } }) {
    await Promise.resolve();
    return { moduleState: { locale: data.target.targetLocale, owner: this.marker } };
  }

  async afterSave(data: { moduleState: Readonly<Record<string, unknown>> }) {
    await Promise.resolve();
    this.read.push({ ...data.moduleState, owner: this.marker });
  }
}

const targeted = (targetLocale: string) =>
  beforeTranslation({
    target: {
      document: { kind: "collection", collection: "pages", id: "doc-1" },
      sourceLocale: "en",
      targetLocale,
    },
  });

describe("one class instance serving two overlapping runs", () => {
  it("gives each run its own state, on the instance itself", async () => {
    const instance = new CountingModule();
    const provenance = registerBuiltIn({
      name: BUILT_IN_MODULE_NAMES.provenance,
      hooks: {
        beforeTranslation: async () => ({
          moduleState: { [BUILT_IN_MODULE_NAMES.provenance]: { secret: 1 } },
        }),
      },
      setup: () => undefined,
    });
    const members = [toChainMember(provenance), toChainMember(instance)];

    const [german, french] = await Promise.all([
      runBeforeTranslation(members, targeted("de"), silent),
      runBeforeTranslation(members, targeted("fr"), silent),
    ]);
    await Promise.all([
      runAfterSave(members, afterSave({ moduleState: french.moduleState }), silent),
      runAfterSave(members, afterSave({ moduleState: german.moduleState }), silent),
    ]);

    expect(instance.read).toEqual([
      { locale: "fr", owner: "instance" },
      { locale: "de", owner: "instance" },
    ]);
    expect(german.moduleState).toHaveProperty([BUILT_IN_MODULE_NAMES.provenance]);
    expect(JSON.stringify(instance.read)).not.toContain(BUILT_IN_MODULE_NAMES.provenance);
  });
});
