// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext.js";
import { useTranslateField } from "../mutations/useTranslateField.js";
import { translationKeys } from "../queries/translationKeys.js";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture.js";

const LOCALES = { source: "en", targets: ["de"] };

function setup() {
  const repository = new InMemoryTranslationRepository(
    [
      { kind: "collection", collection: "header", id: "1" },
      { kind: "global", global: "header" },
    ],
    LOCALES
  );
  const translate = vi.spyOn(repository, "translateField");
  const readGlobal = vi.fn(() => repository.getDocumentState({ kind: "global", global: "header" }));
  const readCollection = vi.fn(() =>
    repository.getDocumentState({ kind: "collection", collection: "header", id: "1" })
  );
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={new QueryClient()}>
      <TranslationRepositoryProvider repository={repository}>
        {children}
      </TranslationRepositoryProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({
      global: useQuery({ queryKey: translationKeys.globalDocument("header"), queryFn: readGlobal }),
      collection: useQuery({
        queryKey: translationKeys.document("header", "1"),
        queryFn: readCollection,
      }),
      translateField: useTranslateField(),
    }),
    { wrapper }
  );
  return { result, translate, readGlobal, readCollection };
}

describe("translating one field of a global", () => {
  it("asks the repository for the global, not for a collection document of the same slug", async () => {
    const { result, translate } = setup();

    await act(() =>
      result.current.translateField.mutateAsync({
        document: { kind: "global", global: "header" },
        fieldPath: "announcement",
        targetLng: "de",
      })
    );

    expect(translate).toHaveBeenCalledWith(
      { kind: "global", global: "header" },
      { field_path: "announcement", target_lng: "de" }
    );
  });

  it("refreshes the reads of the global when it settles", async () => {
    const { result, readGlobal } = setup();
    await waitFor(() => expect(readGlobal).toHaveBeenCalledTimes(1));

    await act(() =>
      result.current.translateField.mutateAsync({
        document: { kind: "global", global: "header" },
        fieldPath: "announcement",
        targetLng: "de",
      })
    );

    await waitFor(() => expect(readGlobal).toHaveBeenCalledTimes(2));
  });

  it("refreshes the reads of a collection document the same way", async () => {
    const { result, readCollection } = setup();
    await waitFor(() => expect(readCollection).toHaveBeenCalledTimes(1));

    await act(() =>
      result.current.translateField.mutateAsync({
        document: { kind: "collection", collection: "header", id: "1" },
        fieldPath: "title",
        targetLng: "de",
      })
    );

    await waitFor(() => expect(readCollection).toHaveBeenCalledTimes(2));
  });
});
