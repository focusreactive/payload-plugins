"use client";

import { getTranslation } from "@payloadcms/translations";
import { FieldError, useConfig, useDocumentInfo, useField, useTranslation } from "@payloadcms/ui";
import type { ClientField, SelectFieldClientProps } from "payload";

import { kitText } from "../translations";
import type { StatusStepsProps } from "../types";
import { useTimeZone } from "../ui/useTimeZone";
import type { ListKey } from "./translations";
import "./list.css";

const OWN_LABELS: Record<string, ListKey> = {
  createdAt: "listCreatedAt",
  updatedAt: "listUpdatedAt",
};

const findField = (fields: ClientField[], name: string): ClientField | undefined => {
  for (const field of fields) {
    if ("name" in field && field.name === name) {
      return field;
    }
    const nested = [
      ...("fields" in field ? field.fields : []),
      ...("tabs" in field ? field.tabs.flatMap((tab) => tab.fields) : []),
    ];
    const found = nested.length > 0 ? findField(nested, name) : undefined;
    if (found) {
      return found;
    }
  }
  return undefined;
};

const NBSP = "\u00A0";

const formatDate = (value: unknown, language: string, timeZone: string | null): string => {
  const date = typeof value === "string" || typeof value === "number" ? new Date(value) : undefined;
  if (!date || Number.isNaN(date.getTime())) {
    return "—";
  }
  if (timeZone === null) {
    return NBSP;
  }
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
};

type Props = SelectFieldClientProps & StatusStepsProps;

export const StatusSteps = ({ field, path, readOnly, dates = [], tones = {} }: Props) => {
  const { i18n, t } = useTranslation();
  const { collectionSlug, savedDocumentData } = useDocumentInfo();
  const { getEntityConfig } = useConfig();
  const { value, setValue, showError } = useField<string>({ path });
  const timeZone = useTimeZone();

  const fields = (collectionSlug ? getEntityConfig({ collectionSlug })?.fields : undefined) ?? [];
  const disabled = Boolean(readOnly || field.admin?.readOnly);
  const legend = field.label ? getTranslation(field.label as string, i18n) : field.name;

  return (
    <div className="admin-kit-steps">
      <fieldset className="admin-kit-steps__set" disabled={disabled}>
        <legend className="admin-kit-steps__legend">{legend}</legend>
        <FieldError path={path} showError={showError} />
        {field.options.map((option) => {
          const optionValue = typeof option === "string" ? option : option.value;
          const label =
            typeof option === "string" ? option : getTranslation(option.label as string, i18n);
          return (
            <label
              className="admin-kit-steps__step"
              data-tone={tones[optionValue]}
              key={optionValue}
            >
              <input
                checked={value === optionValue}
                name={path}
                onChange={() => setValue(optionValue)}
                type="radio"
                value={optionValue}
              />
              {label}
            </label>
          );
        })}
      </fieldset>
      {dates.length > 0 ? (
        <dl className="admin-kit-steps__meta">
          {dates.map((name) => {
            const dateField = findField(fields, name);
            const own = OWN_LABELS[name];
            const fieldLabel = dateField && "label" in dateField ? dateField.label : undefined;
            const label = own
              ? kitText(t, own)
              : fieldLabel
                ? getTranslation(fieldLabel as string, i18n)
                : name;
            const raw = savedDocumentData?.[name];
            const isDate = dateField?.type === "date" || own !== undefined;
            return (
              <div key={name}>
                <dt>{label}</dt>
                <dd className={isDate ? undefined : "admin-kit-steps__mono"}>
                  {isDate
                    ? formatDate(raw, i18n.language, timeZone)
                    : raw === undefined || raw === null
                      ? "—"
                      : String(raw)}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
};
