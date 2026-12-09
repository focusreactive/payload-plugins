// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CollectionDocumentsMissingError,
  CollectionDocumentsProvider,
} from "../api/CollectionDocumentsContext.js";
import { useMatchingDocuments } from "../queries/useMatchingDocuments.js";
import { CONTRACT_DOCUMENTS, CONTRACT_LIMIT } from "./CollectionDocumentsRepository.contract.js";
import { InMemoryCollectionDocumentsRepository } from "./InMemoryCollectionDocumentsRepository.fixture.js";

function Total({ enabled = true, search = "" }: { enabled?: boolean; search?: string }) {
  const { data } = useMatchingDocuments("pages", { locale: "en", search }, enabled);
  return <p>{data ? `total ${data.total}` : "reading"}</p>;
}

const show = (props: Parameters<typeof Total>[0] = {}) => {
  const repository = new InMemoryCollectionDocumentsRepository(CONTRACT_DOCUMENTS, CONTRACT_LIMIT);
  render(
    <CollectionDocumentsProvider repository={repository}>
      <QueryClientProvider client={new QueryClient()}>
        <Total {...props} />
      </QueryClientProvider>
    </CollectionDocumentsProvider>
  );
  return repository;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("reading what a list query matches", () => {
  it("reads through the repository with the query and an abort signal", async () => {
    const repository = show({ search: "cont" });

    expect(await screen.findByText("total 1")).toBeTruthy();
    expect(repository.requests).toHaveLength(1);
    expect(repository.requests[0]?.query).toEqual({ locale: "en", search: "cont" });
    expect(repository.requests[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("reads nothing while it is not wanted", async () => {
    const repository = show({ enabled: false });

    await waitFor(() => expect(screen.getByText("reading")).toBeTruthy());
    expect(repository.requests).toHaveLength(0);
  });

  it("is refused by name outside its provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      render(
        <QueryClientProvider client={new QueryClient()}>
          <Total />
        </QueryClientProvider>
      )
    ).toThrow(CollectionDocumentsMissingError);
  });
});
