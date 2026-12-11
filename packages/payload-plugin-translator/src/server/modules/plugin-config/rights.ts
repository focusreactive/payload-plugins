import { BUILT_IN_MODULE_NAMES, TRANSLATOR_NAMESPACE } from "./builtInNames.js";
import type { RightReference } from "./ModuleRoute.types.js";

export const TRANSLATE: RightReference = { module: TRANSLATOR_NAMESPACE, right: "translate" };

const DOCUMENT_TRANSLATION = BUILT_IN_MODULE_NAMES.documentTranslation;

export const TRANSLATE_IN_BULK: RightReference = {
  module: DOCUMENT_TRANSLATION,
  right: "translateInBulk",
};
export const PUBLISH: RightReference = { module: DOCUMENT_TRANSLATION, right: "publish" };
export const MANAGE_JOBS: RightReference = { module: DOCUMENT_TRANSLATION, right: "manageJobs" };
