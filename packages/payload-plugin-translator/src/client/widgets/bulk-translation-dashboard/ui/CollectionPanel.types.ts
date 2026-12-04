import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies.js";

export type UnlinkedListsAnswer = NonNullable<EnqueueListRequest["unlinked_lists"]>;

export type BatchOptions = { onlyBehind: boolean; anew: boolean; unlinked: UnlinkedListsAnswer };

export type ChangeOptions = (change: Partial<BatchOptions>) => void;
