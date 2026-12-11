// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TranslateKitConfig } from "../../../../types/wire/TranslateKitConfig.js";
import { useBulkSelectionContext } from "../../../entities/bulk-selection/api/BulkSelectionContext.js";
import type { BulkSelectionRepository } from "../../../entities/bulk-selection/model/BulkSelectionRepository.interface.js";
import { useBulkSelectionWrites } from "../../../entities/bulk-selection/mutations/useBulkSelectionWrites.js";
import { useBulkSelection } from "../../../entities/bulk-selection/queries/useBulkSelection.js";
import { CacheProvider } from "../CacheProvider.js";

const auth = vi.hoisted(() => ({ user: null as { id: string | number } | null }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
  useAuth: () => ({ user: auth.user }),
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

const U7_KEY = "translator.bulk-selection.v1:u7:posts";
const U8_KEY = "translator.bulk-selection.v1:u8:posts";

const seen: { repository: BulkSelectionRepository | null; titles: (string | null)[] } = {
  repository: null,
  titles: [],
};

function Probe({ add }: { add?: string }) {
  const { repository } = useBulkSelectionContext();
  const { data } = useBulkSelection("posts");
  const writes = useBulkSelectionWrites("posts");
  seen.repository = repository;
  seen.titles = (data ?? []).map(({ id }) => id);
  useEffect(() => {
    if (add !== undefined) writes.add([{ id: add, title: null }]);
  }, [add]);
  return null;
}

const tree = (add?: string) => (
  <CacheProvider {...config} rightsFor={null}>
    <Probe add={add} />
  </CacheProvider>
);

beforeEach(() => {
  sessionStorage.clear();
  seen.repository = null;
  auth.user = { id: "u7" };
});

describe("the selection across a change of user in the tab", () => {
  it("keeps the repository and the entry when the user becomes null, and starts afresh for another user", async () => {
    const view = render(tree("1"));
    await waitFor(() => expect(seen.titles).toEqual(["1"]));
    const u7Repository = seen.repository;
    expect(sessionStorage.getItem(U7_KEY)).not.toBeNull();

    auth.user = null;
    view.rerender(tree());
    await waitFor(() => expect(seen.titles).toEqual(["1"]));
    expect(seen.repository).toBe(u7Repository);

    auth.user = { id: "u8" };
    view.rerender(tree());
    await waitFor(() => expect(sessionStorage.getItem(U7_KEY)).toBeNull());
    expect(seen.repository).not.toBe(u7Repository);
    expect(seen.titles).toEqual([]);
    expect(sessionStorage.getItem(U8_KEY)).toBeNull();
  });

  it("holds the selection in memory in a tab where no user has been seen", async () => {
    auth.user = null;

    render(tree("1"));

    await waitFor(() => expect(seen.titles).toEqual(["1"]));
    expect(seen.repository?.survivesReload).toBe(false);
    expect(sessionStorage.length).toBe(0);
  });

  it("reads a numeric user id as its string", async () => {
    auth.user = { id: 7 };

    render(tree("1"));

    await waitFor(() =>
      expect(sessionStorage.getItem("translator.bulk-selection.v1:7:posts")).not.toBeNull()
    );
  });
});
