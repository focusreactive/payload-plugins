// @vitest-environment jsdom
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { TranslateKitConfig } from "../../../../types/wire/TranslateKitConfig.js";
import { useBulkSelectionContext } from "../../../entities/bulk-selection/index.js";
import { CacheProvider } from "../CacheProvider.js";

const AUTH = vi.hoisted(() => ({ user: null as { id: number; collection?: string } | null }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
  useAuth: () => ({ user: AUTH.user }),
}));

const config: TranslateKitConfig = {
  basePath: "/translator",
  maxDocumentsPerRequest: 500,
  rights: { translate: true, manageJobs: true },
  abilities: {
    translate: true,
    cancel: true,
    runNow: true,
    staleness: true,
    translateField: true,
    listState: true,
  },
  collections: {},
  globals: {},
};

describe("the admin's composition root", () => {
  it("gives each mount its own cache", () => {
    const seen: QueryClient[] = [];
    function RecordsCache() {
      seen.push(useQueryClient());
      return null;
    }

    render(
      <>
        <CacheProvider {...config} rightsFor={null}>
          <RecordsCache />
        </CacheProvider>
        <CacheProvider {...config} rightsFor={null}>
          <RecordsCache />
        </CacheProvider>
      </>
    );

    expect(new Set(seen).size).toBe(2);
  });

  describe("the selection's owner", () => {
    afterEach(() => {
      cleanup();
      sessionStorage.clear();
      AUTH.user = null;
    });

    const selectionSeenBy = (user: { id: number; collection?: string }) => {
      AUTH.user = user;
      let seen: readonly { id: string }[] = [];
      function ReadsSelection() {
        seen = useBulkSelectionContext().repository.read("pages");
        return null;
      }
      render(
        <CacheProvider {...config} rightsFor={null}>
          <ReadsSelection />
        </CacheProvider>
      );
      return seen;
    };

    it("keeps two users with equal ids in different auth collections apart", () => {
      AUTH.user = { id: 1, collection: "users" };
      function Picks() {
        useBulkSelectionContext().repository.add("pages", [{ id: "9", title: "Nine" }]);
        return null;
      }
      render(
        <CacheProvider {...config} rightsFor={null}>
          <Picks />
        </CacheProvider>
      );
      cleanup();

      expect(selectionSeenBy({ id: 1, collection: "admins" })).toEqual([]);
    });
  });
});
