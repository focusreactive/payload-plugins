// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext.js";
import { useSelectionListState } from "../queries/useSelectionListState.js";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture.js";

const LOCALES = { source: "en", targets: ["de"] };
const idsOf = (count: number) => Array.from({ length: count }, (_, index) => String(index + 1));

function setup(count: number) {
  const repository = new InMemoryTranslationRepository(
    idsOf(count).map((id) => ({ kind: "collection" as const, collection: "pages", id })),
    LOCALES
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <TranslationRepositoryProvider repository={repository}>
        {children}
      </TranslationRepositoryProvider>
    </QueryClientProvider>
  );
  return { repository, wrapper, client };
}

describe("the list state of a selection", () => {
  it("is read in chunks of at most 100 ids, in the selection's order, asking for the counts", async () => {
    const { repository, wrapper } = setup(250);
    const read = vi.spyOn(repository, "getListState");

    const { result } = renderHook(() => useSelectionListState("pages", idsOf(250), true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.state?.docs).toHaveLength(250));
    expect(read.mock.calls.map(([request]) => request.ids.length)).toEqual([100, 100, 50]);
    expect(read.mock.calls[0]?.[0]).toMatchObject({ countUnmatched: true, ids: idsOf(100) });
    expect(result.current.state?.docs.map(({ id }) => id)).toEqual(idsOf(250));
    expect(result.current.answeredIds.size).toBe(250);
    expect(result.current.failedIdCount).toBe(0);
  });

  it("keeps showing the answered chunks while the ids change, for the ids that stayed", async () => {
    const { wrapper } = setup(4);
    const { result, rerender } = renderHook(
      ({ ids }) => useSelectionListState("pages", ids, true),
      { wrapper, initialProps: { ids: idsOf(4) } }
    );
    await waitFor(() => expect(result.current.state?.docs).toHaveLength(4));

    rerender({ ids: ["1", "3", "4"] });

    expect(result.current.pending).toBe(false);
    expect(result.current.state?.docs.map(({ id }) => id)).toEqual(["1", "3", "4"]);
    expect([...result.current.answeredIds]).toEqual(["1", "3", "4"]);
  });

  it("does not ask for the counts when told not to", async () => {
    const { repository, wrapper } = setup(3);
    const read = vi.spyOn(repository, "getListState");

    const { result } = renderHook(() => useSelectionListState("pages", idsOf(3), false), {
      wrapper,
    });

    await waitFor(() => expect(result.current.state?.docs).toHaveLength(3));
    expect(read.mock.calls[0]?.[0].countUnmatched).toBeFalsy();
  });

  it("sends nothing and is not pending for an empty selection", async () => {
    const { repository, wrapper } = setup(0);
    const read = vi.spyOn(repository, "getListState");

    const { result } = renderHook(() => useSelectionListState("pages", [], true), { wrapper });

    await act(() => Promise.resolve());
    expect(read).not.toHaveBeenCalled();
    expect(result.current.pending).toBe(false);
    expect(result.current.state).toBeUndefined();
  });

  it("is pending until the first chunk answers", async () => {
    const { wrapper } = setup(3);

    const { result } = renderHook(() => useSelectionListState("pages", idsOf(3), true), {
      wrapper,
    });

    expect(result.current.pending).toBe(true);
    await waitFor(() => expect(result.current.pending).toBe(false));
  });

  it("keeps the chunks that answered when one fails, counts the ids it could not read, and retries only that one", async () => {
    const { repository, wrapper } = setup(250);
    const real = repository.getListState.bind(repository);
    const read = vi.spyOn(repository, "getListState");
    let failing = true;
    read.mockImplementation((request) => {
      if (failing && request.ids[0] === "101") return Promise.reject(new Error("down"));
      return real(request);
    });

    const { result } = renderHook(() => useSelectionListState("pages", idsOf(250), true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.failedIdCount).toBe(100));
    expect(result.current.state?.docs).toHaveLength(150);
    expect(result.current.answeredIds.has("1")).toBe(true);
    expect(result.current.answeredIds.has("101")).toBe(false);

    failing = false;
    read.mockClear();
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.failedIdCount).toBe(0));
    expect(read.mock.calls.map(([request]) => request.ids[0])).toEqual(["101"]);
    expect(result.current.state?.docs).toHaveLength(250);
  });
});

describe("the list state of a selection whose refresh fails", () => {
  it("keeps what it already read and does not count it as failed", async () => {
    const { repository, wrapper, client } = setup(3);
    const { result } = renderHook(() => useSelectionListState("pages", idsOf(3), true), {
      wrapper,
    });
    await waitFor(() => expect(result.current.state?.docs).toHaveLength(3));

    vi.spyOn(repository, "getListState").mockRejectedValue(new Error("down"));
    const failing = vi.spyOn(repository, "getListState");
    await act(() => client.invalidateQueries());
    expect(failing).toHaveBeenCalled();
    await waitFor(() =>
      expect(
        client
          .getQueryCache()
          .getAll()
          .some(({ state }) => state.status === "error")
      ).toBe(true)
    );

    expect(result.current.failedIdCount).toBe(0);
    expect(result.current.state?.docs).toHaveLength(3);
  });

  it("does not count as failed the ids it kept from before when a changed chunk fails", async () => {
    const { repository, wrapper, client } = setup(3);
    const { result, rerender } = renderHook(
      ({ ids }) => useSelectionListState("pages", ids, true),
      { wrapper, initialProps: { ids: idsOf(3) } }
    );
    await waitFor(() => expect(result.current.state?.docs).toHaveLength(3));

    vi.spyOn(repository, "getListState").mockRejectedValue(new Error("down"));
    rerender({ ids: idsOf(2) });

    await waitFor(() =>
      expect(
        client
          .getQueryCache()
          .getAll()
          .some(({ state }) => state.status === "error")
      ).toBe(true)
    );
    expect(result.current.answeredIds.size).toBe(2);
    expect(result.current.failedIdCount).toBe(0);
  });
});
