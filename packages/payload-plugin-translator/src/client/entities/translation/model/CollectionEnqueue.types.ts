import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies.js";

export type UnlinkedListsAnswer = Exclude<
  NonNullable<EnqueueListRequest["unlinked_lists"]>,
  "rebuild"
>;
