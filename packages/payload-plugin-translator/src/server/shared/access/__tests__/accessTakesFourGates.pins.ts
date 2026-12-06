/** Never imported and never run: `check-types` fails if any `@ts-expect-error` below stops being an error. */

import type { PayloadRequest } from "payload";

import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";

/** The shape a sibling plugin's access policy hands out: the whole request, nothing of ours. */
type ForeignGate = (args: {
  req: PayloadRequest;
  id?: number | string;
  data?: unknown;
}) => Promise<boolean>;

declare const foreign: ForeignGate;
declare const staff: (req: PayloadRequest) => boolean;

export const plainFunctionsAreAccepted: TranslatorAccess = {
  translate: ({ req }) => staff(req),
  translateInBulk: ({ req }) => staff(req),
  publish: async ({ req }) => staff(req),
  manageJobs: ({ req, channel }) => channel === "session" && staff(req),
};

export const aForeignPolicyIsAccepted: TranslatorAccess = {
  translate: foreign,
  translateInBulk: foreign,
  publish: foreign,
  manageJobs: foreign,
};

// @ts-expect-error every capability is answered: there is no "open by omission"
export const oneMissingIsRefused: TranslatorAccess = {
  translate: foreign,
  translateInBulk: foreign,
  publish: foreign,
};

export const aWhereClauseIsRefused: TranslatorAccess = {
  // @ts-expect-error a gate answers yes or no, never a filter the plugin cannot read
  translate: () => ({ id: { equals: 1 } }),
  translateInBulk: foreign,
  publish: foreign,
  manageJobs: foreign,
};
