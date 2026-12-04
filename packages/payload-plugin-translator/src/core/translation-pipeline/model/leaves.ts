import type { IdPath } from "../../domain/content-projection/idPath.js";
import type { TranslatableValue } from "../../domain/translation-providers/index.js";
import type { Member } from "./CallPlan.types.js";

type Leaf = { readonly indices: readonly number[] };

export const membersOf = (
  leaf: Leaf,
  values: Readonly<Record<number, TranslatableValue>>
): Member[] => {
  return leaf.indices.flatMap((index) => {
    const value = values[index];
    return value ? [{ index, value }] : [];
  });
};

export function leavesOf(addressByIndex: readonly IdPath[]): Leaf[] {
  const leaves: Leaf[] = [];
  let open: number[] = [];
  let openAddress: IdPath | undefined;

  for (const [index, address] of addressByIndex.entries()) {
    if (address !== openAddress && open.length > 0) {
      leaves.push({ indices: open });
      open = [];
    }
    openAddress = address;
    open.push(index);
  }
  if (open.length > 0) leaves.push({ indices: open });
  return leaves;
}
