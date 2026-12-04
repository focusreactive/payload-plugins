import {
  DEFAULT_LIST_POLICY,
  ListPolicySchema,
  type ListPolicy,
} from "../../../core/domain/row-pairing/index.js";
import { readJson } from "../../../core/kernel/utils/readJson.js";

const isDefault = (lists: ListPolicy): boolean => {
  return (
    lists.rebuild === DEFAULT_LIST_POLICY.rebuild &&
    lists.unlinkedLists === DEFAULT_LIST_POLICY.unlinkedLists &&
    Object.keys(lists.answers).length === 0
  );
};

export const storedLists = (lists?: ListPolicy): string | null => {
  return lists === undefined || isDefault(lists) ? null : JSON.stringify(lists);
};

export function listsFromStore(stored: string | null): ListPolicy {
  if (stored === null) return DEFAULT_LIST_POLICY;
  const parsed = ListPolicySchema.safeParse(readJson(stored));
  return parsed.success ? parsed.data : DEFAULT_LIST_POLICY;
}
