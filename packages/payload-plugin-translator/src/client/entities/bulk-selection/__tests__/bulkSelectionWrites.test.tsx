// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BulkSelectionProvider } from "../api/BulkSelectionContext.js";
import { SessionStorageBulkSelectionRepository } from "../api/SessionStorageBulkSelectionRepository.js";
import { SelectionWriteRefusedError } from "../model/SelectionWriteRefusedError.js";
import { useBulkSelectionWrites } from "../mutations/useBulkSelectionWrites.js";
import { useBulkSelection } from "../queries/useBulkSelection.js";
import { useSelectedIds } from "../queries/useSelectedIds.js";

const entry = (id: string) => ({ id, title: `Title ${id}` });

beforeEach(() => {
  sessionStorage.clear();
});

const setUp = (extra = false) => {
  const repository = new SessionStorageBulkSelectionRepository("u7");
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={new QueryClient()}>
      <BulkSelectionProvider repository={repository} userId="u7">
        {children}
      </BulkSelectionProvider>
    </QueryClientProvider>
  );
  const view = renderHook(
    () => ({
      writes: useBulkSelectionWrites("posts"),
      read: useBulkSelection("posts"),
      ids: useSelectedIds("posts"),
      other: extra ? useBulkSelectionWrites("posts") : null,
    }),
    { wrapper }
  );
  return { repository, view };
};

describe("the selection through the cache", () => {
  it("is not read until the first render has run, and reads what storage holds", async () => {
    sessionStorage.setItem(
      "translator.bulk-selection.v1:u7:posts",
      JSON.stringify([entry("1"), entry("2")])
    );

    const { view } = setUp();

    expect(view.result.current.ids).toBeUndefined();
    await waitFor(() => expect(view.result.current.ids).toEqual(new Set(["1", "2"])));
  });

  it("lands two writes made in one tick and leaves the cache equal to storage", async () => {
    const { repository, view } = setUp();
    await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));

    act(() => {
      view.result.current.writes.add([entry("1")]);
      view.result.current.writes.add([entry("2")]);
      view.result.current.writes.remove(["1"]);
    });

    await waitFor(() => expect(view.result.current.read.data).toEqual([entry("2")]));
    expect(repository.read("posts")).toEqual([entry("2")]);
  });

  it("keeps the cache as it was when storage refuses a write, and names the refusal", async () => {
    const { repository, view } = setUp();
    await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
    act(() => view.result.current.writes.add([entry("1")]));
    await waitFor(() => expect(view.result.current.read.data).toEqual([entry("1")]));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    act(() => view.result.current.writes.add([entry("2")]));

    await waitFor(() =>
      expect(view.result.current.writes.latestWriteRefusal).toBeInstanceOf(
        SelectionWriteRefusedError
      )
    );
    expect(view.result.current.read.data).toEqual([entry("1")]);
    vi.restoreAllMocks();
    expect(repository.read("posts")).toEqual([entry("1")]);
  });
});

describe("a refused write, seen from another writer of the same selection", () => {
  it("is the error of the latest write, and is gone after the next write lands", async () => {
    const { view } = setUp(true);
    await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    act(() => view.result.current.writes.add([entry("1")]));

    await waitFor(() =>
      expect(view.result.current.other?.latestWriteRefusal).toBeInstanceOf(
        SelectionWriteRefusedError
      )
    );
    full.mockRestore();
    act(() => view.result.current.writes.add([entry("2")]));

    await waitFor(() => expect(view.result.current.other?.latestWriteRefusal).toBeNull());
    expect(view.result.current.writes.latestWriteRefusal).toBeNull();
  });
});
