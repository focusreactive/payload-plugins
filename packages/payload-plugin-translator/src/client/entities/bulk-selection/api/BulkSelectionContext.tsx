"use client";

import { createContext, useContext, type PropsWithChildren } from "react";

import type { BulkSelectionRepository } from "../model/BulkSelectionRepository.interface.js";
import type { UserId } from "../model/SelectionEntry.types.js";

export class BulkSelectionMissingError extends Error {
  constructor() {
    super(
      "A bulk-selection hook was called outside BulkSelectionProvider: render the component under the translator's admin provider."
    );
    this.name = "BulkSelectionMissingError";
  }
}

type BulkSelection = { repository: BulkSelectionRepository; userId: UserId | null };

const BulkSelectionContext = createContext<BulkSelection | null>(null);

type BulkSelectionProviderProps = PropsWithChildren<BulkSelection>;

export function BulkSelectionProvider({
  repository,
  userId,
  children,
}: BulkSelectionProviderProps) {
  return (
    <BulkSelectionContext.Provider value={{ repository, userId }}>
      {children}
    </BulkSelectionContext.Provider>
  );
}

export function useBulkSelectionContext(): BulkSelection {
  const selection = useContext(BulkSelectionContext);
  if (selection === null) throw new BulkSelectionMissingError();
  return selection;
}
