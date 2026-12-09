/**
 * Never imported and never run: `check-types` fails if any `@ts-expect-error` below stops being an error.
 */

import type { PayloadRequest } from "payload";

import { documentTranslation } from "../../../../composition/modules/index.js";
import type { DocumentTranslationAccess } from "../../../../types/DocumentTranslationAccess.types.js";
import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import type { ComponentContext } from "../../../modules/plugin-config/ComponentContext.interface.js";
import type { ModuleContext } from "../../../modules/plugin-config/types.js";

type SiblingPolicyGate = (args: {
  req: PayloadRequest;
  id?: number | string;
  data?: unknown;
}) => Promise<boolean>;

declare const foreign: SiblingPolicyGate;
declare const staff: (req: PayloadRequest) => boolean;
declare const handler: (req: PayloadRequest) => Promise<Response>;
declare const ctx: ModuleContext;
declare const components: ComponentContext;

export const plainFunctionsAreAccepted: TranslatorAccess = {
  translate: ({ req }) => staff(req),
};

export const aForeignPolicyIsAccepted: TranslatorAccess = { translate: foreign };

export const theModulePlainFunctionsAreAccepted: DocumentTranslationAccess = {
  translateInBulk: ({ req }) => staff(req),
  publish: async ({ req }) => staff(req),
  manageJobs: ({ req, channel }) => channel === "session" && staff(req),
};

export const theModuleForeignPolicyIsAccepted: DocumentTranslationAccess = {
  translateInBulk: foreign,
  publish: foreign,
  manageJobs: foreign,
};

export const aSingleKeyIsAnswerable = documentTranslation({
  access: theModuleForeignPolicyIsAccepted,
});

// @ts-expect-error the plugin answers one right: a record with no translate is refused
export const translateMissing: TranslatorAccess = {};

export const theOldFourKeysAreRefusedAsALiteral: TranslatorAccess = {
  translate: foreign,
  // @ts-expect-error the other three rights are answered at documentTranslation({ access })
  publish: foreign,
};

// @ts-expect-error every right of the module is answered: translateInBulk is missing
export const bulkMissing: DocumentTranslationAccess = { publish: foreign, manageJobs: foreign };

// @ts-expect-error every right of the module is answered: publish is missing
export const publishMissing: DocumentTranslationAccess = {
  translateInBulk: foreign,
  manageJobs: foreign,
};

// @ts-expect-error every right of the module is answered: manageJobs is missing
export const manageJobsMissing: DocumentTranslationAccess = {
  translateInBulk: foreign,
  publish: foreign,
};

// @ts-expect-error the module's rights are required: there is no default
export const noArgument = documentTranslation();

// @ts-expect-error the module's rights are required: an empty object answers none
export const emptyObject = documentTranslation({});

export const aWhereClauseIsRefused: TranslatorAccess = {
  // @ts-expect-error a gate answers yes or no, never a filter the plugin cannot read
  translate: () => ({ id: { equals: 1 } }),
};

// @ts-expect-error a right is a module and a name, never a bare string
ctx.addRoute({ method: "get", path: "/export", right: "translate", handler });

components.addSlot({
  slot: "beforeListTable",
  component: { path: "/components/Export", exportName: "Export" },
  // @ts-expect-error a right is a module and a name, never a bare string
  right: "translate",
});
