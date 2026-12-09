import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { RebuildTarget } from "../../../entities/translation/index.js";

export type RebuildQuestion = readonly (RebuildTarget & { readonly code: LocaleCode })[];
