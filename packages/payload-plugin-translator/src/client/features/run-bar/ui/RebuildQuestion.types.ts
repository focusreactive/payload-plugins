import type { LocaleCode } from "../../../../types/wire/primitives";
import type { RebuildTarget } from "../../../entities/translation/index";

export type RebuildQuestion = readonly (RebuildTarget & { readonly code: LocaleCode })[];
