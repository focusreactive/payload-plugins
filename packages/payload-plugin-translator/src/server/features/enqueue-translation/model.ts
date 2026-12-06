import { z } from "zod";
import type { CollectionSlug } from "payload";

import { isObject } from "../../../core/kernel/utils/isObject.js";

import type { EnqueueAssignment } from "../../modules/task-runner/types.js";
import {
  DocumentIndependentFilterSchema,
  TranslationFilterSchema,
} from "../../../core/domain/selection/index.js";
import {
  ListAnswersSchema,
  UnlinkedListsAnswerSchema,
} from "../../../core/domain/row-pairing/index.js";
import type { TranslatableTextPresence } from "../../../core/domain/content-projection/holdsTranslatableText.js";
import type { CollectionCanHoldText } from "../_lib/index.js";
import type { TranslatorAccess } from "../../shared/access/index.js";

const declaredToBeRefused = (message: string) => {
  return z.never({ invalid_type_error: message }).optional();
};

export const wholeDocumentOnly = (locales: readonly string[]): string =>
  `This collection keeps no drafts, so a translation is written live and Payload refuses a write that leaves a required field empty. Nothing is written yet in ${locales.join(", ")}, so ask for the whole document there: send no \`filters\`.`;

const SAY_IT_IN_FILTERS =
  "Say what the run translates in `filters` — the leaf addresses themselves, or the name of a rule that produces them.";

const ONE_DOCUMENT =
  "This route translates one document, because a leaf address names the one document it was read from. Send a list of documents to the list route.";

const AskedOfEveryRoute = z.object({
  source_lng: declaredToBeRefused(
    "`source_lng` was removed. Every translation is made from localization.defaultLocale."
  ),
  target_lng: z.union([z.string().nonempty(), z.array(z.string().nonempty()).min(1)]),
  collection_slug: z.string().nonempty(),
  publish_on_translation: z.boolean().optional().default(false),
  filters: z.array(TranslationFilterSchema).optional(),
  rebuild: z.boolean().optional().default(false),
  unlinked_lists: UnlinkedListsAnswerSchema.optional().default("skip"),
  strategy: declaredToBeRefused(`\`strategy\` was removed. ${SAY_IT_IN_FILTERS}`),
  selection: declaredToBeRefused(`\`selection\` was merged into \`filters\`. ${SAY_IT_IN_FILTERS}`),
  criteria: declaredToBeRefused(`\`criteria\` was merged into \`filters\`. ${SAY_IT_IN_FILTERS}`),
});

export type EnqueueAsk = z.infer<typeof AskedOfEveryRoute>;

const NARROWS_A_RUN = ["filters", "unlinked_lists", "unlinked_list_answers"] as const;

const rebuildStandsAlone = (body: unknown, ctx: z.RefinementCtx): unknown => {
  if (!isObject(body) || body.rebuild !== true) return body;
  for (const member of NARROWS_A_RUN) {
    if (member in body) {
      ctx.addIssue({
        code: "custom",
        path: [member],
        message: `\`${member}\` cannot be sent with \`rebuild\`: a rebuild translates the whole document.`,
      });
    }
  }
  return body;
};

export const EnqueueDocumentInputSchema = z.preprocess(
  rebuildStandsAlone,
  AskedOfEveryRoute.extend({
    collection_id: z.array(z.coerce.string().nonempty()).length(1, { message: ONE_DOCUMENT }),
    unlinked_list_answers: ListAnswersSchema.default({}),
    select_all: declaredToBeRefused(
      `\`select_all\` is not accepted here, at any value. ${ONE_DOCUMENT}`
    ),
  })
);

export const EnqueueListInputSchema = z.preprocess(
  rebuildStandsAlone,
  AskedOfEveryRoute.extend({
    collection_id: z.array(z.coerce.string().nonempty()).nonempty(),
    select_all: z.boolean().optional(),
    filters: z.array(DocumentIndependentFilterSchema).optional(),
    unlinked_list_answers: declaredToBeRefused(
      "`unlinked_list_answers` names lists of one document; answer for a batch with `unlinked_lists`."
    ),
  })
);

export type EnqueueConfig = {
  availableCollections: Set<CollectionSlug>;
  maxDocumentsPerRequest: number;
  holdsText: TranslatableTextPresence;
  canHoldText: CollectionCanHoldText;
  access: TranslatorAccess;
};

export type EnqueueAssignmentOutput = {
  collection_slug: string;
  collection_id: string;
  target_lng: string;
  handle: string;
};

export const toAssignmentOutputs = (assigned: EnqueueAssignment[]): EnqueueAssignmentOutput[] =>
  assigned.map((entry) => ({
    collection_slug: entry.collectionSlug,
    collection_id: entry.collectionId,
    target_lng: entry.targetLng,
    handle: entry.handle,
  }));
