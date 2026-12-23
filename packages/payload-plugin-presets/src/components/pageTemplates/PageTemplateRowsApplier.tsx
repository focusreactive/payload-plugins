"use client";

import {
  toast,
  useConfig,
  useDocumentInfo,
  useForm,
  useServerFunctions,
  useTranslation,
} from "@payloadcms/ui";
import type { FormState } from "payload";
import { useEffect, useRef } from "react";

import { PAGE_TEMPLATE_QUERY_KEY } from "../../constants";
import type { TemplateProblem } from "../../pageTemplates/templateRows";
import type { Row } from "../../pageTemplates/types";
import { fieldSchemaPathsOf } from "./fieldSchemaPaths";
import { applyRowsToForm, type BuildRowState } from "./formRows";

export type PageTemplateRowsApplierProps =
  | { name: string; rows: Record<string, Row[]>; skipped: number; problem?: undefined }
  | { problem: TemplateProblem };

type BuiltFormState = { state?: FormState | null };

const EVERY_FIELD = { fields: true } as const;

const NO_PREFERENCES = { fields: {} };

const forgetTheTemplate = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete(PAGE_TEMPLATE_QUERY_KEY);
  window.history.replaceState(window.history.state, "", url);
};

export function PageTemplateRowsApplier(props: PageTemplateRowsApplierProps) {
  const { getFormState } = useServerFunctions();
  const { addFieldRow, removeFieldRow, getDataByPath } = useForm();
  const { collectionSlug } = useDocumentInfo();
  const { getEntityConfig } = useConfig();
  const { t } = useTranslation();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || collectionSlug === undefined) return;
    started.current = true;
    if (props.problem !== undefined) {
      toast.error(t(`presetsPlugin:pageTemplates:${props.problem}` as never));
      forgetTheTemplate();
      return;
    }
    const { name, rows, skipped } = props;
    const build: BuildRowState = async (schemaPath, row) => {
      const built = (await getFormState({
        collectionSlug,
        data: row,
        docPermissions: EVERY_FIELD,
        docPreferences: NO_PREFERENCES,
        initialBlockData: row,
        mockRSCs: true,
        operation: "create",
        renderAllFields: false,
        schemaPath,
        skipValidation: true,
      } as Parameters<typeof getFormState>[0])) as BuiltFormState;
      if (!built.state) throw new Error(`No form state for "${schemaPath}"`);
      return built.state;
    };
    const fields = getEntityConfig({ collectionSlug })?.fields ?? [];
    const form = {
      rowCount: (path: string) => getDataByPath<unknown[] | undefined>(path)?.length ?? 0,
      removeFieldRow,
      addFieldRow,
    };
    const apply = async () => {
      try {
        await applyRowsToForm(
          form,
          build,
          rows,
          fieldSchemaPathsOf(collectionSlug, fields, Object.keys(rows))
        );
        toast.success(t("presetsPlugin:pageTemplates:applied" as never, { name }));
        if (skipped > 0) {
          toast.warning(t("presetsPlugin:pageTemplates:skipped" as never, { count: skipped }));
        }
      } catch {
        toast.error(t("presetsPlugin:pageTemplates:loadFailed" as never));
      } finally {
        forgetTheTemplate();
      }
    };
    void apply();
  }, [
    addFieldRow,
    collectionSlug,
    getDataByPath,
    getEntityConfig,
    getFormState,
    props,
    removeFieldRow,
    t,
  ]);

  return null;
}
