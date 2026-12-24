import { type FieldHookArgs, Forbidden, ValidationError } from "payload";

import { AB_MAX_VARIANT_TOTAL, AB_PENDING_PERCENTAGES_FIELD } from "../constants";
import type { AbAccess } from "../types/config";
import { isValidPercentage } from "../utils/percentage";

const MAX_ENTRIES = AB_MAX_VARIANT_TOTAL;

const isSplit = (value: unknown): value is Record<string, number> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length <= MAX_ENTRIES &&
  Object.values(value).every(isValidPercentage);

export const buildPendingPercentagesHook =
  (access: AbAccess) =>
  async ({ value, overrideAccess, req }: FieldHookArgs) => {
    if (value == null || (typeof value === "object" && Object.keys(value).length === 0)) {
      return value;
    }
    if (!isSplit(value)) {
      throw new ValidationError({
        errors: [
          {
            path: AB_PENDING_PERCENTAGES_FIELD,
            message: `Each variant takes a whole percentage from 1 to ${AB_MAX_VARIANT_TOTAL}.`,
          },
        ],
      });
    }
    if (!(overrideAccess || (await access.splitTraffic({ req })))) {
      throw new Forbidden(req.t);
    }
    return value;
  };
