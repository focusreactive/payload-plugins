"use client";

import { createContext, useContext, type PropsWithChildren } from "react";

import type { CollectionDocumentsRepository } from "../model/CollectionDocumentsRepository.interface.js";

export class CollectionDocumentsMissingError extends Error {
  constructor() {
    super(
      "useCollectionDocumentsRepository() was called outside CollectionDocumentsProvider: render the component under the translator's admin provider."
    );
    this.name = "CollectionDocumentsMissingError";
  }
}

const CollectionDocumentsContext = createContext<CollectionDocumentsRepository | null>(null);

type CollectionDocumentsProviderProps = PropsWithChildren<{
  repository: CollectionDocumentsRepository;
}>;

export function CollectionDocumentsProvider({
  repository,
  children,
}: CollectionDocumentsProviderProps) {
  return (
    <CollectionDocumentsContext.Provider value={repository}>
      {children}
    </CollectionDocumentsContext.Provider>
  );
}

export function useCollectionDocumentsRepository(): CollectionDocumentsRepository {
  const repository = useContext(CollectionDocumentsContext);
  if (repository === null) throw new CollectionDocumentsMissingError();
  return repository;
}
