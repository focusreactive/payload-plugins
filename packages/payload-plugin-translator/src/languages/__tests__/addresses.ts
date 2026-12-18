import { walkAddress } from "../../core/domain/content-projection/walkAddress";
import type { IdPath, TranslationTarget } from "../../traversal/index";

export const addressOf = (path: IdPath): string => String(walkAddress(path));

export const addressesOf = (targets: readonly TranslationTarget[]): string[] =>
  targets.map((target) => addressOf(target.idPath));
