import { afterEach, describe, it, expect, vi } from "vitest";
import type { Config } from "payload";

import { configureAutoTranslate } from "../AutoTranslate.wiring.js";
import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../../core/domain/auto-translate/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TaskRunnerFactory } from "../../task-runner/index.js";
import { fingerprintsOf } from "../../provenance/__tests__/fixtures/fingerprinter.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { saveRuntime } from "./fixtures/saveRuntime.js";

const start = (rule: Record<string, unknown>) => {
  const collection = { slug: "posts", custom: { [AUTO_TRANSLATE_CUSTOM_KEY]: rule } };
  const config = {
    collections: [collection],
    localization: { locales: ["en", "de", "fr"], defaultLocale: "en" },
  } as unknown as Config;

  configureAutoTranslate(
    { collections: [collection] },
    fingerprintsOf(new Map() as CollectionSchemaMap),
    saveRuntime({
      taskRunnerFactory: (() => ({})) as unknown as TaskRunnerFactory,
      runRecordStoreFactory: () => storeDouble(),
    })
  ).configure({ collections: new Set(["posts"]), globals: new Set<string>() })(config);

  return (config.collections?.[0] as { custom?: Record<string, { targets: string[] }> })?.custom?.[
    AUTO_TRANSLATE_CUSTOM_KEY
  ];
};

const warnings = () => vi.mocked(console.warn).mock.calls.map(([message]) => String(message));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("auto-translate translates from the original", () => {
  it("starts with a sourceLocale that is the original, and says it is no longer needed", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(start({ targets: ["de"], sourceLocale: "en" })?.targets).toEqual(["de"]);
    expect(warnings().filter((message) => message.includes("sourceLocale"))).toEqual([
      expect.stringMatching(/posts[\s\S]*no longer needed/u),
    ]);
  });

  it("refuses to start with a sourceLocale that is not the original, naming the collection and both locales", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const refusal = () => start({ targets: ["fr"], sourceLocale: "de" });

    expect(refusal).toThrow(TranslatorConfigError);
    expect(refusal).toThrow(/posts/u);
    expect(refusal).toThrow(/"de"[\s\S]*"en"/u);
  });

  it("says nothing about the source when none is configured", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    start({ targets: ["de", "fr"] });

    expect(warnings()).toEqual([]);
  });
});

describe("a target list written for a former original", () => {
  it("warns once, naming the collection and the original, and keeps the other targets", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(start({ targets: ["en", "de", "fr"] })?.targets).toEqual(["de", "fr"]);
    expect(warnings()).toEqual([expect.stringMatching(/posts[\s\S]*"en"[\s\S]*original/u)]);
  });

  it("refuses to start when the original is the only target, naming the collection and the original", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const refusal = () => start({ targets: ["en"] });

    expect(refusal).toThrow(TranslatorConfigError);
    expect(refusal).toThrow(/posts/u);
    expect(refusal).toThrow(/"en"[\s\S]*original/u);
  });

  it("refuses to start when the targets hold only the original and locales the project does not have", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const refusal = () => start({ targets: ["en", "xx"] });

    expect(refusal).toThrow(TranslatorConfigError);
    expect(refusal).toThrow(/xx/u);
    expect(refusal).toThrow(/"en"[\s\S]*original/u);
  });
});
