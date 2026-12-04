export const PLUGIN_FIELD_MARK = "translatorKitField";

export const isMarkedByPlugin = (field: { custom?: Record<string, unknown> }): boolean => {
  return field.custom?.[PLUGIN_FIELD_MARK] === true;
};
