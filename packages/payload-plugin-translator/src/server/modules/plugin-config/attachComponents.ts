import { TranslatorConfigError } from "../../../core/errors/index";
import type { TranslatorSettings } from "../../../settings";

import { componentContextFor, describeColumn, describeSlot } from "./componentContextFor";
import type { AttachedComponent, Contribution } from "./Contribution.types";
import type { RightTable } from "./RightTable";
import type { TranslationComponent } from "./TranslationComponent.interface";

const describeContribution = (contribution: Contribution): string => {
  if (contribution.kind === "slot") return describeSlot(contribution.slot);
  return describeColumn(contribution.column);
};

function describeComponent(attached: AttachedComponent): string {
  if (attached.contributions.length === 0) return "a component that attached nothing";
  return attached.contributions.map(describeContribution).join(", ");
}

export function attachComponents(
  components: readonly TranslationComponent[],
  deps: { settings: Pick<TranslatorSettings, "basePath">; rights: RightTable }
): AttachedComponent[] {
  return components.map((component) => {
    const contributions: Contribution[] = [];
    component.attach(componentContextFor(deps, contributions));
    return { component, contributions };
  });
}

export function refuseUnmetNeeds(
  attached: readonly AttachedComponent[],
  listed: ReadonlySet<string>
): void {
  for (const one of attached) {
    for (const need of one.component.needs ?? []) {
      if (listed.has(need)) continue;
      throw new TranslatorConfigError(
        `payload-plugin-translator: the component (${describeComponent(one)}) needs the module ` +
          `"${need}", which is not listed in \`modules\`. List the module, or leave the component out.`
      );
    }
  }
}

export function componentsNeeding(
  attached: readonly AttachedComponent[],
  moduleNames: readonly string[]
): string[] {
  return attached
    .filter((one) => (one.component.needs ?? []).some((need) => moduleNames.includes(need)))
    .map(describeComponent);
}
