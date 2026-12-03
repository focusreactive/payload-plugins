"use client";

import { FieldLabel, TextareaInput, TextInput, useField } from "@payloadcms/ui";
import type { ChangeEvent, ReactNode } from "react";
import { getSeoClientConfig } from "../../client-config/registry";
import { measureDescription, measureTitle } from "../../measure/measure";
import type { RangeOverride } from "../../measure/measure";
import type { SeoFieldKind } from "../../server/generate/prompts";
import { Tooltip, TooltipText, TooltipTitle } from "../../ui/Tooltip";
import { cn, OUTLINE_BUTTON_CLASS } from "../../utils/style";
import { AutoPublishIcon, ErrorIcon, GenerateIcon, SpinnerIcon } from "./icons";
import { Meter } from "./Meter";
import { useCanGenerate } from "./useCanGenerate";
import { useGenerate } from "./useGenerate";
import { useSeoTranslation } from "../../translations/useSeoTranslation";

interface SeoFieldProps {
  path: string;
  field?: {
    label?: Record<string, string> | string;
    required?: boolean;
    admin?: { description?: Record<string, string> | string };
  };
  readOnly?: boolean;
  kind: SeoFieldKind;
  showButton?: boolean;
  generateOnPublish?: boolean;
  range?: RangeOverride;
}

interface InjectedComponents {
  Label?: ReactNode;
  Description?: ReactNode;
  BeforeInput?: ReactNode;
  AfterInput?: ReactNode;
  Error?: ReactNode;
}

export function SeoField(props: SeoFieldProps) {
  const { path, field, readOnly, kind, showButton, generateOnPublish, range } = props;
  const { t } = useSeoTranslation();
  const fieldState = useField<string>({ path });
  const { value, setValue, showError } = fieldState;
  const injected: InjectedComponents =
    (fieldState as { customComponents?: InjectedComponents }).customComponents ?? {};
  const text = value ?? "";
  const { enabled, fieldRanges } = getSeoClientConfig();
  const canGenerate = useCanGenerate(enabled);
  const measurement =
    kind === "title"
      ? measureTitle(text, range, fieldRanges.title)
      : measureDescription(text, range, fieldRanges.description);

  const { generate, status, error } = useGenerate({ kind, measurement, setValue });
  const loading = status === "loading";

  const labelRow = (
    <div className="flex min-h-[26px] items-center justify-between gap-[12px] pb-[5px] [&_.field-label]:pb-0!">
      {injected.Label ?? <FieldLabel label={field?.label} path={path} required={field?.required} />}

      <span className="inline-flex items-center gap-[8px]">
        {status === "error" && (
          <Tooltip
            align="end"
            content={
              <>
                <TooltipTitle>{t("field.generationFailed")}</TooltipTitle>
                <TooltipText>{error ?? t("field.unchanged")}</TooltipText>
              </>
            }
            side="bottom"
          >
            <ErrorIcon
              aria-label={t("field.generationFailed")}
              className="size-[14px] text-seo-bad"
            />
          </Tooltip>
        )}

        {generateOnPublish && canGenerate && (
          <Tooltip
            align="end"
            content={
              <>
                <TooltipTitle>{t("field.auto.title")}</TooltipTitle>
                <TooltipText>{t(`field.auto.body.${kind}`)}</TooltipText>
              </>
            }
            side="bottom"
          >
            <AutoPublishIcon
              aria-label={t("field.auto.label")}
              className="size-[14px] text-neutral-500"
            />
          </Tooltip>
        )}

        {showButton && canGenerate && (
          <button
            className={OUTLINE_BUTTON_CLASS}
            disabled={loading || readOnly}
            onClick={generate}
            type="button"
          >
            {loading ? (
              <SpinnerIcon className="size-[14px] animate-spin" />
            ) : (
              <GenerateIcon className="size-[14px]" />
            )}

            {t(loading ? "field.generating" : "field.generate")}
          </button>
        )}
      </span>
    </div>
  );

  const commonInputProps = {
    AfterInput: injected.AfterInput,
    BeforeInput: injected.BeforeInput,
    Description: injected.Description,
    Error: injected.Error,
    Label: labelRow,
    description: injected.Description ? undefined : field?.admin?.description,
    path,
    readOnly: loading || readOnly,
    showError,
    value: text,
  };

  return (
    <div className={cn("seo-generated-field mb-[20px] last:mb-0", showError && "error")}>
      {kind === "description" ? (
        <TextareaInput
          {...commonInputProps}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setValue(e.target.value)}
          rows={3}
        />
      ) : (
        <TextInput
          {...commonInputProps}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setValue(e.target.value)}
        />
      )}

      <Meter
        hasText={text.trim().length > 0}
        kind={kind}
        loading={loading}
        measurement={measurement}
      />
    </div>
  );
}

export default SeoField;
