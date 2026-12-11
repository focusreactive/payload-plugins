// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it } from "vitest";

import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext.js";
import { useQueueDocumentTranslation } from "../mutations/useQueueDocumentTranslation.js";
import { useDocumentTranslationState } from "../queries/useDocumentTranslationState.js";
import { translationKeys } from "../queries/translationKeys.js";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture.js";

const LOCALES = { source: "en", targets: ["de", "fr"] };

function setup() {
  const repository = new InMemoryTranslationRepository(
    [
      { kind: "collection", collection: "header", id: "1" },
      { kind: "global", global: "header" },
    ],
    LOCALES
  );
  const client = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <TranslationRepositoryProvider repository={repository}>
        {children}
      </TranslationRepositoryProvider>
    </QueryClientProvider>
  );
  return { client, wrapper };
}

describe("the keys of the translation reads", () => {
  it("name a global's document apart from a collection document of the same slug", () => {
    expect(translationKeys.globalDocument("header")).toEqual(["translation", "global", "header"]);
    expect(translationKeys.document("header", "1")).toEqual([
      "translation",
      "document",
      "header",
      "1",
    ]);
  });
});

describe("a global's translation state", () => {
  it("is read without an id and kept under the global's key, beside a collection document of that slug", async () => {
    const { client, wrapper } = setup();

    const { result } = renderHook(
      () => ({
        global: useDocumentTranslationState({ kind: "global", global: "header" }),
        document: useDocumentTranslationState({
          kind: "collection",
          collection: "header",
          id: "1",
        }),
      }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.global.data).toBeDefined());
    await waitFor(() => expect(result.current.document.data).toBeDefined());
    expect(result.current.global.data).toMatchObject({ global: "header" });
    expect(result.current.document.data).toMatchObject({ collection: "header", id: "1" });
    expect(client.getQueryData(translationKeys.globalDocument("header"))).toBe(
      result.current.global.data
    );
  });

  it("shows a run queued on the global, once the reads are refreshed, and not on the document", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        global: useDocumentTranslationState({ kind: "global", global: "header" }),
        document: useDocumentTranslationState({
          kind: "collection",
          collection: "header",
          id: "1",
        }),
        queue: useQueueDocumentTranslation(),
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.global.data).toBeDefined());

    await act(() => result.current.queue.mutateAsync({ global: "header", target_lng: ["de"] }));

    await waitFor(() =>
      expect(result.current.global.data?.locales.find((l) => l.locale === "de")?.run).not.toBeNull()
    );
    expect(result.current.document.data?.locales.every((l) => l.run === null)).toBe(true);
  });
});
