// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { RouteCutOff } from "../../../../server/modules/plugin-config/RouteCutOff.js";

import CacheProviderServer from "../CacheProvider.server.js";

vi.mock("@payloadcms/ui", () => ({
  useAuth: () => ({ user: null }),
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
}));

const registered = [
  { method: "post", path: "/translator/enqueue" },
  { method: "delete", path: "/translator/cancel" },
  { method: "get", path: "/translator/list-state/:collection_slug" },
] as const;

function Abilities({ seen }: { seen: (abilities: unknown) => void }) {
  seen(useTranslateKitConfig().abilities);
  return null;
}

async function abilitiesFor(cutOff: RouteCutOff) {
  let abilities: unknown;
  const element = await CacheProviderServer({
    basePath: "/translator",
    maxDocumentsPerRequest: 500,
    collections: {},
    globals: {},
    registered: [...registered],
    routeCutOff: cutOff,
    children: <Abilities seen={(value) => (abilities = value)} />,
  });
  render(element);
  return abilities;
}

describe("the server cache provider", () => {
  it("hands the client the abilities of the routes that registered, listState included", async () => {
    expect(await abilitiesFor(new RouteCutOff())).toEqual({
      translate: true,
      cancel: true,
      runNow: false,
      staleness: false,
      translateField: false,
      listState: true,
    });
  });

  it("takes away the routes cut off at onInit, from the first render", async () => {
    const cutOff = new RouteCutOff();
    cutOff.record([{ method: "post", path: "/translator/enqueue" }]);

    expect(await abilitiesFor(cutOff)).toMatchObject({ translate: false, cancel: true });
  });
});
