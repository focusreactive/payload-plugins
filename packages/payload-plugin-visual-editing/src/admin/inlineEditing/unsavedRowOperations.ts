import type { VeRowOperation, VeRowOperationAnswer, VeRowsField } from "../../shared/protocol.js";

import { inverseOf } from "../../shared/rowOperation.js";

export type UnsavedRowOperation = { field: VeRowsField; inverse: VeRowOperation | null };

export interface UnsavedRowOperations {
  applied(field: VeRowsField, operation: VeRowOperation, answer: VeRowOperationAnswer): void;
  count(): number;
  saved(count: number): void;
  takeNewestFirst(): UnsavedRowOperation[];
}

export function createUnsavedRowOperations(): UnsavedRowOperations {
  let unsaved: UnsavedRowOperation[] = [];

  return {
    applied(field, operation, answer) {
      unsaved = [...unsaved, { field, inverse: inverseOf(operation, answer) }];
    },
    count: () => unsaved.length,
    saved(count) {
      unsaved = unsaved.slice(count);
    },
    takeNewestFirst() {
      const taken = [...unsaved].reverse();
      unsaved = [];
      return taken;
    },
  };
}
