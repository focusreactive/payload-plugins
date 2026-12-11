import { z } from "zod";

import type { ListPolicy } from "./ListPolicy.types.js";

export const DEFAULT_LIST_POLICY: ListPolicy = {
  rebuild: false,
  unlinkedLists: "skip",
  answers: {},
};

export const UnlinkedListsAnswerSchema = z.enum(["skip", "append", "replace", "rebuild"]);

export const ListAnswersSchema = z.record(z.string().min(1), z.enum(["append", "replace"]));

export const ListPolicySchema = z.object({
  rebuild: z.boolean(),
  unlinkedLists: UnlinkedListsAnswerSchema,
  answers: ListAnswersSchema.default({}),
});
