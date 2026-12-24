import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { ClientField, Field, FlattenedField, Option } from "payload";

export const optionsOf = (
  field: ClientField | Field | FlattenedField | undefined
): Option[] | undefined => (field && "options" in field ? field.options : undefined);

export const optionValue = (option: Option) => (typeof option === "string" ? option : option.value);

export const optionLabel = (options: Option[] | undefined, value: string, i18n: I18nClient) => {
  const option = options?.find((candidate) => optionValue(candidate) === value);
  return option && typeof option !== "string"
    ? getTranslation(option.label as string, i18n)
    : value;
};
