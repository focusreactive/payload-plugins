import { describe, expect, it } from "vitest";

import { toChainMember } from "../../plugin-config/toChainMember.js";
import type { TranslationModule } from "../../plugin-config/TranslationModule.interface.js";
import { runAfterSave, runBeforeTranslation } from "../index.js";

import { afterSave, beforeTranslation, collectingLogger } from "./fixtures/run.js";

const silent = collectingLogger();

describe("what a hand-written module is handed", () => {
  it("receives exactly the published keys before the translation", async () => {
    let seen: string[] = [];
    const subject: TranslationModule = {
      name: "audit",
      beforeTranslation: async (data) => {
        seen = Object.keys(data).sort();
        return {};
      },
    };

    await runBeforeTranslation([toChainMember(subject)], beforeTranslation(), silent);

    expect(seen).toEqual(["payload", "sourceData", "target"]);
  });

  it("receives exactly the published keys after the save, with no leaves and no scope", async () => {
    let seen: string[] = [];
    const subject: TranslationModule = {
      name: "audit",
      afterSave: async (data) => {
        seen = Object.keys(data).sort();
      },
    };

    await runAfterSave([toChainMember(subject)], afterSave(), silent);

    expect(seen).toEqual(["moduleState", "payload", "target"]);
  });
});

const carrying = (name: string, value: unknown): TranslationModule => ({
  name,
  beforeTranslation: async () => ({ moduleState: { value } }),
});

describe("a module's own state", () => {
  it("reaches that module's afterSave as the object its beforeTranslation returned", async () => {
    let read: unknown;
    const subject: TranslationModule = {
      ...carrying("audit", 1),
      afterSave: async (data) => {
        read = data.moduleState;
      },
    };
    const members = [toChainMember(subject)];

    const joined = await runBeforeTranslation(members, beforeTranslation(), silent);
    await runAfterSave(members, afterSave({ moduleState: joined.moduleState }), silent);

    expect(read).toEqual({ value: 1 });
  });

  it("is an empty object when the module returned none", async () => {
    let read: unknown;
    const subject: TranslationModule = {
      name: "audit",
      beforeTranslation: async () => ({}),
      afterSave: async (data) => {
        read = data.moduleState;
      },
    };
    const members = [toChainMember(subject)];

    const joined = await runBeforeTranslation(members, beforeTranslation(), silent);
    await runAfterSave(members, afterSave({ moduleState: joined.moduleState }), silent);

    expect(read).toEqual({});
  });

  it("never shows another module's state, and keeps the contribution under the module's own name", async () => {
    let read: unknown;
    const reader: TranslationModule = {
      name: "reader",
      afterSave: async (data) => {
        read = data.moduleState;
      },
    };
    const members = [toChainMember(carrying("writer", "mine")), toChainMember(reader)];

    const joined = await runBeforeTranslation(members, beforeTranslation(), silent);
    await runAfterSave(members, afterSave({ moduleState: joined.moduleState }), silent);

    expect(joined.moduleState).toEqual({ writer: { value: "mine" } });
    expect(read).toEqual({});
  });

  it("cannot reach provenance's slot by writing under its name", async () => {
    const sneaky: TranslationModule = {
      name: "sneaky",
      beforeTranslation: async () => ({
        moduleState: { "translator:provenance": "forged" },
      }),
    };

    const joined = await runBeforeTranslation([toChainMember(sneaky)], beforeTranslation(), silent);

    expect(Object.keys(joined.moduleState)).toEqual(["sneaky"]);
  });
});
