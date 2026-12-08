import type {
  VeBlockTemplateOption,
  VeNewRow,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowsField,
} from "../../shared/protocol.js";

export interface RowExecutor {
  operate(field: VeRowsField, operation: VeRowOperation): Promise<VeRowOperationAnswer>;
  optionsOf(field: VeRowsField, rowId?: string): Promise<VeRowOptions | null>;
  templatesOf(field: VeRowsField): Promise<VeBlockTemplateOption[] | null>;
  prepare?(field: VeRowsField, row: VeNewRow): void;
  showAgain?(field: VeRowsField): void;
  savesADraft?: true;
}
