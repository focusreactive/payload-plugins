import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Field } from "payload";

import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { ENDPOINTS } from "../../../../types/wire/endpoints.js";
import { TRANSLATE } from "../../../modules/plugin-config/rights.js";

import { createFieldRoute } from "../route.js";
import { translationLanguages } from "../../_lib/index.js";
import { DEFAULT_FIELD_TEXT_LIMIT } from "../../../../settings.js";

const schemaMap = new Map([
  ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }] as Field[]],
]) as CollectionSchemaMap;
const provider: TranslationProvider = { translate: vi.fn() };

const configWith = (globals: string[]) => {
  return {
    managed: { collections: new Set(["posts"]), globals: new Set(globals) },
    schemaMap,
    translationProvider: provider,
    walk: translationLanguages(),
    fieldTextLimit: DEFAULT_FIELD_TEXT_LIMIT,
  };
};

describe("createFieldRoute (contract)", () => {
  it("is POST /field alone, asked against translate, when no global is listed", () => {
    const routes = createFieldRoute(configWith([]));

    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ method: "post", path: "/field", right: TRANSLATE });
  });

  it("adds POST /global/:global_slug/field, asked against translate, when a global is listed", () => {
    const routes = createFieldRoute(configWith(["header"]));

    expect(routes.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "post /field",
      "post /global/:global_slug/field",
    ]);
    expect(routes[1]).toMatchObject({ right: TRANSLATE });
    expect(ENDPOINTS.globalTranslateField).toEqual({
      method: "post",
      path: "/global/:global_slug/field",
    });
  });
});
