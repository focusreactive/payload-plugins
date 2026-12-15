import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Endpoint, PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { resolveSettings } from "../../../settings.js";
import { storeDouble } from "../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { CancelHandler } from "../cancel/handler.js";
import { createTranslationRoutes } from "../createTranslationRoutes.js";
import { EnqueueTranslationHandler } from "../enqueue-translation/handler.js";
import { GetDocumentStateHandler } from "../get-document-state/handler.js";
import { GetDocumentStatusHandler } from "../get-document-status/handler.js";
import { TranslateFieldHandler } from "../translate-field/handler.js";
import { createFieldRoute } from "../translate-field/route.js";
import { translationLanguages } from "../_lib/index.js";
import { RunTranslationHandler } from "../run-translation/handler.js";
import { RetryTranslationHandler } from "../retry-translation/handler.js";
import {
  createDismissStalenessRoute,
  createGetDocumentStalenessRoute,
} from "../staleness/route.js";
import { DismissStalenessHandler } from "../staleness/dismissStaleness.handler.js";
import { GetDocumentStalenessHandler } from "../staleness/getDocumentStaleness.handler.js";
import { checksGranted, served } from "./served.js";

const FEATURES = dirname(dirname(fileURLToPath(import.meta.url)));

const sourcesUnder = (dir: string): string[] => {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "__tests__") return [];
    if (statSync(path).isDirectory()) return sourcesUnder(path);
    return path.endsWith(".ts") ? [path] : [];
  });
};

const managed = { collections: new Set(["posts"]), globals: new Set(["header"]) };

const endpoints = (): Endpoint[] => {
  const stalenessFactory = vi.fn();
  return served([
    ...createTranslationRoutes({
      taskRunnerFactory: {
        create: vi.fn(),
        capabilities: { stop: true, run: true, retry: true },
        report: vi.fn(),
      },
      runRecordStoreFactory: () => storeDouble(),
      managed,
      schemaMap: new Map(),
      state: { fingerprintOf: () => null },
      canHoldText: () => true,
      holdsText: () => true,
      checks: checksGranted,
      settings: resolveSettings({}),
    }),
    ...createGetDocumentStalenessRoute({ managed, stalenessFactory }),
    ...createDismissStalenessRoute({ managed, stalenessFactory }),
    ...createFieldRoute({
      managed,
      schemaMap: new Map(),
      translationProvider: { translate: vi.fn() },
      walk: translationLanguages(),
      fieldTextLimit: 100,
    }),
  ]);
};

const request = {
  headers: new Headers({ "content-type": "application/json" }),
  user: { id: "anna", collection: "users" },
  payload: {},
  routeParams: { global_slug: "header" },
  json: async () => ({}),
} as unknown as PayloadRequest;

const SERVED_BY = [
  ["delete", "/translator/global/:global_slug/cancel", CancelHandler],
  ["post", "/translator/global/:global_slug/enqueue", EnqueueTranslationHandler],
  ["get", "/translator/global/:global_slug/document-state", GetDocumentStateHandler],
  ["get", "/translator/global/:global_slug/document", GetDocumentStatusHandler],
  ["post", "/translator/global/:global_slug/run", RunTranslationHandler],
  ["post", "/translator/global/:global_slug/retry", RetryTranslationHandler],
  ["get", "/translator/global/:global_slug/stale", GetDocumentStalenessHandler],
  ["post", "/translator/global/:global_slug/stale/dismiss", DismissStalenessHandler],
  ["post", "/translator/global/:global_slug/field", TranslateFieldHandler],
] as const;

describe("a global route is served by the handler of the collection route", () => {
  it("has no handler class of its own for a global", () => {
    const classes = sourcesUnder(FEATURES).flatMap((file) =>
      [...readFileSync(file, "utf-8").matchAll(/class\s+(\w*Global\w*)/gu)].map((one) => one[1])
    );

    expect(classes).toEqual([]);
  });

  it.each(SERVED_BY)(
    "%s %s reaches handleGlobal of the handler the collection route uses",
    async (method, path, Handler) => {
      const handleGlobal = vi
        .spyOn(
          Handler.prototype as unknown as { handleGlobal: () => Promise<Response> },
          "handleGlobal"
        )
        .mockResolvedValue(Response.json({}));
      const endpoint = endpoints().find((one) => one.method === method && one.path === path);
      if (!endpoint) throw new Error(`no route ${method} ${path}`);

      await endpoint.handler(request);

      expect(handleGlobal).toHaveBeenCalledTimes(1);
      handleGlobal.mockRestore();
    }
  );
});
