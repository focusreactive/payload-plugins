import { z } from "zod";
import type { PayloadRequest } from "payload";

import { collectionAddressOf } from "../../../core/domain/document-address/index.js";
import { isObject } from "../../../core/kernel/utils/isObject.js";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";
import type { EnqueueAssignment } from "../../modules/task-runner/types.js";
import type { DocumentStalenessFactory } from "../../modules/provenance/index.js";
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

const declaredToBeRefused = (message: string) => {
  return z.never({ error: message }).optional();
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

export type EnqueueAsk = Omit<z.infer<typeof AskedOfEveryRoute>, "collection_slug">;

const NARROWS_A_RUN = [
  "filters",
  "unlinked_lists",
  "unlinked_list_answers",
  "locale_scopes",
] as const;

const SHARED_BY_EVERY_LOCALE = ["filters", "unlinked_list_answers"] as const;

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

const targetsOf = (targetLng: string | readonly string[]): readonly string[] => {
  return typeof targetLng === "string" ? [targetLng] : targetLng;
};

const scopedPerLocaleOnly = (
  body: { target_lng: string | readonly string[]; locale_scopes?: Record<string, unknown> },
  ctx: z.RefinementCtx
): void => {
  if (body.locale_scopes === undefined) return;
  const targets = targetsOf(body.target_lng);
  for (const locale of Object.keys(body.locale_scopes)) {
    if (!targets.includes(locale)) {
      ctx.addIssue({
        code: "custom",
        path: ["locale_scopes", locale],
        message: `\`locale_scopes\` names ${locale}, which is not one of \`target_lng\`.`,
      });
    }
  }
};

const sharedOrPerLocale = (body: unknown, ctx: z.RefinementCtx): unknown => {
  if (!isObject(body) || !("locale_scopes" in body)) return body;
  for (const member of SHARED_BY_EVERY_LOCALE) {
    if (member in body) {
      ctx.addIssue({
        code: "custom",
        path: [member],
        message: `\`${member}\` cannot be sent with \`locale_scopes\`: give each locale its own in \`locale_scopes\`.`,
      });
    }
  }
  return body;
};

const LocaleScopeSchema = z
  .object({
    filters: z.array(TranslationFilterSchema).optional(),
    unlinked_list_answers: ListAnswersSchema.optional(),
  })
  .strict();

export const EnqueueDocumentInputSchema = z.preprocess(
  (body, ctx) => sharedOrPerLocale(rebuildStandsAlone(body, ctx), ctx),
  AskedOfEveryRoute.extend({
    collection_id: z.array(z.coerce.string().nonempty()).length(1, { message: ONE_DOCUMENT }),
    unlinked_list_answers: ListAnswersSchema.default({}),
    locale_scopes: z.record(z.string().nonempty(), LocaleScopeSchema).optional(),
    select_all: declaredToBeRefused(
      `\`select_all\` is not accepted here, at any value. ${ONE_DOCUMENT}`
    ),
  }).superRefine(scopedPerLocaleOnly)
);

export const EnqueueGlobalInputSchema = z.preprocess(
  (body, ctx) => sharedOrPerLocale(rebuildStandsAlone(body, ctx), ctx),
  AskedOfEveryRoute.omit({ collection_slug: true })
    .extend({
      unlinked_list_answers: ListAnswersSchema.default({}),
      locale_scopes: z.record(z.string().nonempty(), LocaleScopeSchema).optional(),
    })
    .strict()
    .superRefine(scopedPerLocaleOnly)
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
    locale_scopes: declaredToBeRefused(
      "`locale_scopes` narrows each locale of one document; a batch takes one scope in `filters`."
    ),
  })
);

export type EnqueueConfig = {
  managed: ManagedDocuments;
  maxDocumentsPerRequest: number;
  holdsText: TranslatableTextPresence;
  canHoldText: CollectionCanHoldText;
  mayPublish(req: PayloadRequest): Promise<boolean>;
  stalenessFactory?: DocumentStalenessFactory;
};

export type EnqueueAssignmentOutput = {
  collection_slug: string;
  collection_id: string;
  target_lng: string;
  handle: string;
};

export const toAssignmentOutputs = (assigned: EnqueueAssignment[]): EnqueueAssignmentOutput[] =>
  assigned.map((entry) => {
    const { collection, id } = collectionAddressOf(entry.work.document);
    return {
      collection_slug: collection,
      collection_id: id,
      target_lng: entry.work.targetLng,
      handle: entry.handle,
    };
  });

export const toGlobalAssignmentOutputs = (
  assigned: EnqueueAssignment[]
): Omit<EnqueueAssignmentOutput, "collection_slug" | "collection_id">[] =>
  assigned.map((entry) => ({ target_lng: entry.work.targetLng, handle: entry.handle }));
