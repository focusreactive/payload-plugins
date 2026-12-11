import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import type { Config } from "payload";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../../core/domain/auto-translate/index.js";
import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { fingerprintsOf } from "../../provenance/__tests__/fixtures/fingerprinter.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import type { RunRecordStore } from "../../runs/RunRecordStore.interface.js";
import type { TaskRunnerFactory } from "../../task-runner/index.js";

import { configureAutoTranslate } from "../AutoTranslate.wiring.js";
import { saveRuntime } from "./fixtures/saveRuntime.js";

const ORIGINAL = "en";
const LOCALES = [
  { code: "en", label: "English" },
  { code: "de", label: "German" },
  { code: "fr", label: "French" },
];

type Rule = { targets: string[]; sourceLocale?: unknown };
type Collection = { slug: string; custom: Record<string, unknown> };

const collection = (slug: string, rule: Rule): Collection => ({
  slug,
  custom: { [AUTO_TRANSLATE_CUSTOM_KEY]: rule },
});

const unusedTaskRunnerFactory = (() => {
  throw new Error("the source check does not run tasks");
}) as unknown as TaskRunnerFactory;

const build = (
  collections: Collection[],
  options: { managed?: string[]; localization?: boolean } = {}
): Config => {
  const { managed = collections.map((c) => c.slug), localization = true } = options;
  const config = {
    collections,
    ...(localization ? { localization: { defaultLocale: ORIGINAL, locales: LOCALES } } : {}),
  } as unknown as Config;
  return configureAutoTranslate(
    { collections },
    fingerprintsOf(new Map()),
    saveRuntime({
      taskRunnerFactory: unusedTaskRunnerFactory,
      runRecordStoreFactory: () => storeDouble() as unknown as RunRecordStore,
    })
  ).configure({ collections: new Set(managed), globals: new Set<string>() })(config);
};

const thrownBy = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("expected the config build to throw");
};

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : "");

let warn: MockInstance<typeof console.warn>;

const sourceLocaleWarnings = (): string[] =>
  warn.mock.calls
    .map((args) => args.map(String).join(" "))
    .filter((m) => m.includes("sourceLocale"));

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
});

describe("a rule that writes no sourceLocale", () => {
  it("builds the config without a word when the field is absent", () => {
    build([collection("posts", { targets: ["de"] })]);

    expect(warn).not.toHaveBeenCalled();
  });

  it("builds the config without a word when the field is undefined", () => {
    build([collection("posts", { targets: ["de"], sourceLocale: undefined })]);

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("a sourceLocale that is exactly the project's default locale", () => {
  it("lets the plugin start", () => {
    expect(() =>
      build([collection("posts", { targets: ["de"], sourceLocale: ORIGINAL })])
    ).not.toThrow();
  });

  it("warns once about sourceLocale", () => {
    build([collection("posts", { targets: ["de"], sourceLocale: ORIGINAL })]);

    expect(sourceLocaleWarnings()).toHaveLength(1);
  });

  it("names the collection in the warning", () => {
    build([collection("posts", { targets: ["de"], sourceLocale: ORIGINAL })]);

    expect(sourceLocaleWarnings()[0]).toContain("posts");
  });

  it("says sourceLocale is no longer needed", () => {
    build([collection("posts", { targets: ["de"], sourceLocale: ORIGINAL })]);

    expect(sourceLocaleWarnings()[0]).toMatch(/no longer needed/iu);
  });
});

describe("a sourceLocale that is anything else", () => {
  it("refuses another configured locale", () => {
    expect(
      thrownBy(() => build([collection("posts", { targets: ["fr"], sourceLocale: "de" })]))
    ).toBeInstanceOf(TranslatorConfigError);
  });

  it("refuses the default locale written in another case", () => {
    expect(
      thrownBy(() => build([collection("posts", { targets: ["de"], sourceLocale: "EN" })]))
    ).toBeInstanceOf(TranslatorConfigError);
  });

  it("refuses a locale the project does not have", () => {
    expect(
      thrownBy(() => build([collection("posts", { targets: ["de"], sourceLocale: "pt" })]))
    ).toBeInstanceOf(TranslatorConfigError);
  });

  it("refuses a value that is not a string", () => {
    expect(
      thrownBy(() => build([collection("posts", { targets: ["de"], sourceLocale: 42 })]))
    ).toBeInstanceOf(TranslatorConfigError);
  });

  it("refuses null, which is a value that is not a string", () => {
    expect(
      thrownBy(() => build([collection("posts", { targets: ["de"], sourceLocale: null })]))
    ).toBeInstanceOf(TranslatorConfigError);
  });

  describe("the refusal names", () => {
    const refusal = () =>
      messageOf(
        thrownBy(() => build([collection("articles", { targets: ["fr"], sourceLocale: "de" })]))
      );

    it("the collection", () => {
      expect(refusal()).toContain("articles");
    });

    it("the value", () => {
      expect(refusal()).toMatch(/\bde\b/u);
    });

    it("the project's default locale", () => {
      expect(refusal()).toMatch(/\ben\b/u);
    });

    it("a non-string value", () => {
      expect(
        messageOf(
          thrownBy(() => build([collection("posts", { targets: ["de"], sourceLocale: 42 })]))
        )
      ).toMatch(/\b42\b/u);
    });
  });
});

describe("when the source is judged", () => {
  it("leaves a collection the plugin does not manage alone", () => {
    expect(() =>
      build([collection("posts", { targets: ["de"], sourceLocale: "fr" })], { managed: [] })
    ).not.toThrow();
  });

  it("says nothing about an unmanaged collection's sourceLocale", () => {
    build([collection("posts", { targets: ["de"], sourceLocale: ORIGINAL })], { managed: [] });

    expect(sourceLocaleWarnings()).toEqual([]);
  });

  it("does not refuse a sourceLocale while localization is off", () => {
    expect(() =>
      build([collection("posts", { targets: ["de"], sourceLocale: "fr" })], {
        localization: false,
      })
    ).not.toThrow();
  });

  it("says nothing about sourceLocale while localization is off", () => {
    build([collection("posts", { targets: ["de"], sourceLocale: ORIGINAL })], {
      localization: false,
    });

    expect(sourceLocaleWarnings()).toEqual([]);
  });

  it("refuses a collection failing both source and targets for its source", () => {
    const error = thrownBy(() =>
      build([collection("posts", { targets: ["xx"], sourceLocale: "pt" })])
    );

    expect(messageOf(error)).toMatch(/\bpt\b/u);
  });
});

describe("a global that names a sourceLocale", () => {
  const buildGlobal = (rule: Rule): Config => {
    const header = collection("header", rule);
    const config = {
      globals: [header],
      localization: { defaultLocale: ORIGINAL, locales: LOCALES },
    } as unknown as Config;
    return configureAutoTranslate(
      { globals: [header] },
      fingerprintsOf(new Map()),
      saveRuntime({
        taskRunnerFactory: unusedTaskRunnerFactory,
        runRecordStoreFactory: () => storeDouble() as unknown as RunRecordStore,
      })
    ).configure({ collections: new Set<string>(), globals: new Set(["header"]) })(config);
  };

  it("is refused when it is not the original, naming the global", () => {
    const error = thrownBy(() => buildGlobal({ targets: ["fr"], sourceLocale: "de" }));

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect(messageOf(error)).toContain('global "header"');
  });

  it("is warned about when it is the original", () => {
    buildGlobal({ targets: ["de"], sourceLocale: ORIGINAL });

    expect(sourceLocaleWarnings()).toEqual([expect.stringContaining('global "header"')]);
  });
});
