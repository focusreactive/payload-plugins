import type {
  VeBlockTemplateOption,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
  VeRowsField,
} from "../../shared/protocol.js";

export interface RowExecutor {
  operate(field: VeRowsField, operation: VeRowOperation): Promise<VeRowOperationAnswer>;
  optionsOf(field: VeRowsField, rowId?: string): Promise<VeRowOptions | null>;
  templatesOf(field: VeRowsField): Promise<VeBlockTemplateOption[] | null>;
  savesADraft?: true;
}
