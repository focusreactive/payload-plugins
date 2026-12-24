import { AB_MAX_VARIANT_TOTAL } from "../constants";

export const isValidPercentage = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= AB_MAX_VARIANT_TOTAL;
