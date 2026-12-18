import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../../core/domain/auto-translate/index";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap";
import type { TaskRunnerFactory } from "../../task-runner/index";
import { configureAutoTranslate } from "../AutoTranslate.wiring";
import { fingerprintsOf } from "../../provenance/__tests__/fixtures/fingerprinter";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore";
import { saveRuntime } from "./fixtures/saveRuntime";

const runner = { create: vi.fn() } as unknown as TaskRunnerFactory;
const schemaMap = new Map() as CollectionSchemaMap;

const collection = (custom: Record<string, unknown>) => ({
  collections: [{ slug: "posts", custom }],
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a collection still carrying the removed auto-translate option", () => {
  it("is warned about at boot, rather than quietly translating the whole document", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    configureAutoTranslate(
      collection({ [AUTO_TRANSLATE_CUSTOM_KEY]: { targets: ["de"], strategy: "skip_existing" } }),
      fingerprintsOf(schemaMap),
      saveRuntime({ taskRunnerFactory: runner, runRecordStoreFactory: () => storeDouble() })
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("`strategy` was removed"));
  });

  it("is left alone when it carries no such option", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    configureAutoTranslate(
      collection({ [AUTO_TRANSLATE_CUSTOM_KEY]: { targets: ["de"] } }),
      fingerprintsOf(schemaMap),
      saveRuntime({ taskRunnerFactory: runner, runRecordStoreFactory: () => storeDouble() })
    );

    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining("`strategy` was removed"));
  });

  it("is warned about on a global too, naming the global", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    configureAutoTranslate(
      {
        globals: [
          {
            slug: "header",
            custom: { [AUTO_TRANSLATE_CUSTOM_KEY]: { targets: ["de"], strategy: "skip_existing" } },
          },
        ],
      },
      fingerprintsOf(schemaMap),
      saveRuntime({ taskRunnerFactory: runner, runRecordStoreFactory: () => storeDouble() })
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('global "header"'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("`strategy` was removed"));
  });
});
