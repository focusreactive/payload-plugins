import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Field } from "payload";

import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createFieldRoute } from "../route.js";
import { translationLanguages } from "../../_lib/index.js";
import { DEFAULT_FIELD_TEXT_LIMIT } from "../../../../settings.js";

const schemaMap = new Map([
  ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }] as Field[]],
]) as CollectionSchemaMap;
const provider: TranslationProvider = { translate: vi.fn() };

describe("createFieldRoute (contract)", () => {
  it("is POST /field, asked against translate", () => {
    const route = createFieldRoute({
      schemaMap,
      translationProvider: provider,
      walk: translationLanguages(),
      fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
    });

    expect(route).toMatchObject({ method: "post", path: "/field", right: TRANSLATE });
  });
});
