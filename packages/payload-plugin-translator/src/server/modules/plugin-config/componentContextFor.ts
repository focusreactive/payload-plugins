import { TranslatorConfigError } from "../../../core/errors/index";
import type { TranslatorGate } from "../../../types/TranslatorAccess.types";
import type { TranslatorSettings } from "../../../settings";

import type {
  ComponentColumn,
  ComponentContext,
  ComponentSlot,
} from "./ComponentContext.interface";
import type { Contribution } from "./Contribution.types";
import type { RightReference } from "./ModuleRoute.types";
import type { RightTable } from "./RightTable";

type ComponentContextDeps = {
  settings: Pick<TranslatorSettings, "basePath">;
  rights: RightTable;
};

export function describeSlot(slot: ComponentSlot): string {
  return `${slot.slot} ${slot.component.path}`;
}

export function describeColumn(column: ComponentColumn): string {
  return `column ${column.name} ${column.cell.path}`;
}

/**
 * Resolves each right at attach, so an unknown right stops the config at boot, not at render.
 */
export function componentContextFor(
  { settings, rights }: ComponentContextDeps,
  into: Contribution[]
): ComponentContext {
  const gateOf = (reference: RightReference | undefined, target: string): TranslatorGate => {
    const gate = reference ? rights.resolve(reference) : undefined;
    if (!gate) {
      const named = reference ? `"${reference.module}.${reference.right}"` : "no right";
      throw new TranslatorConfigError(
        `payload-plugin-translator: the component "${target}" names ${named}, which does not exist ` +
          "or belongs to a module that is not listed. Every slot and column names a right of " +
          '"translator" or of a listed module.'
      );
    }
    return gate;
  };

  return Object.freeze({
    settings: Object.freeze({ basePath: settings.basePath }),
    addSlot(slot: ComponentSlot): void {
      const gate = gateOf(slot.right, describeSlot(slot));
      into.push({ kind: "slot", slot, gate });
    },
    addColumn(column: ComponentColumn): void {
      const gate = gateOf(column.right, describeColumn(column));
      into.push({ kind: "column", column, gate });
    },
  });
}
