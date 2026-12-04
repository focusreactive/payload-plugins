import type { UnlinkedListsAnswer } from "../../../entities/translation/index.js";

export type BatchOptions = { onlyBehind: boolean; anew: boolean; unlinked: UnlinkedListsAnswer };

export type ChangeOptions = (change: Partial<BatchOptions>) => void;
