import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies";

export type UnlinkedListsAnswer = Exclude<
  NonNullable<EnqueueListRequest["unlinked_lists"]>,
  "rebuild"
>;
