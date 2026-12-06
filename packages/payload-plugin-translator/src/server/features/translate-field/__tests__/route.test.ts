import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Field, PayloadRequest } from "payload";

import type { TranslatorAccess } from "../../../shared/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";

import { createFieldRoute } from "../route.js";
import { translationLanguages } from "../../_lib/index.js";
import { DEFAULT_FIELD_TEXT_LIMIT } from "../../../../settings.js";

const OPEN_ON_PURPOSE = {
  translate: () => true,
  translateInBulk: () => true,
  publish: () => true,
  manageJobs: () => true,
};
// Route-contract tests: pin path + method + access-guard wiring. Handler logic
// and the shared wrappers are covered by their own unit tests.
const schemaMap = new Map([
  ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }] as Field[]],
]) as CollectionSchemaMap;
const provider: TranslationProvider = { translate: vi.fn() };
const denyAccess: TranslatorAccess = {
  translate: vi.fn().mockReturnValue(false),
  translateInBulk: vi.fn().mockReturnValue(false),
  publish: vi.fn().mockReturnValue(false),
  manageJobs: vi.fn().mockReturnValue(false),
};

describe("createFieldRoute (contract)", () => {
  it("registers POST at {basePath}/field with the default basePath", () => {
    const endpoint = createFieldRoute({
      schemaMap,
      translationProvider: provider,
      walk: translationLanguages(),
      fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
      access: OPEN_ON_PURPOSE,
    });
    expect(endpoint.path).toBe("/translator/field");
    expect(endpoint.method).toBe("post");
  });

  it("honors a custom basePath", () => {
    const endpoint = createFieldRoute({
      schemaMap,
      translationProvider: provider,
      walk: translationLanguages(),
      fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
      access: OPEN_ON_PURPOSE,
      basePath: "/i18n",
    });
    expect(endpoint.path).toBe("/i18n/field");
  });

  it("applies the access guard — a denied request gets 403 and never reaches the handler", async () => {
    const endpoint = createFieldRoute({
      schemaMap,
      translationProvider: provider,
      walk: translationLanguages(),
      fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
      access: denyAccess,
    });

    const response = await endpoint.handler({
      user: { id: "editor" },
    } as unknown as PayloadRequest);

    expect(response.status).toBe(403);
    expect(denyAccess.translate).toHaveBeenCalled();
    expect(provider.translate).not.toHaveBeenCalled();
  });
});
