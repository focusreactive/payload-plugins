"use client";

import {
  toast,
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
import { applyRowsToForm, type BuildRowState } from "./formRows";

export type PageTemplateRowsApplierProps = { templateId: string } & (
  | {
      name: string;
      rows: Record<string, Row[]>;
      schemaPaths: Record<string, string>;
      skipped: number;
      problem?: undefined;
    }
  | { problem: TemplateProblem }
);

type BuiltFormState = { state?: FormState | null };

const NO_PREFERENCES = { fields: {} };

const MOUNT_TOAST_DELAY = 100;

const isStillAsked = (templateId: string) =>
  new URLSearchParams(window.location.search).get(PAGE_TEMPLATE_QUERY_KEY) === templateId;

const forgetTheTemplate = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete(PAGE_TEMPLATE_QUERY_KEY);
  window.history.replaceState(window.history.state, "", url);
};

export function PageTemplateRowsApplier(props: PageTemplateRowsApplierProps) {
  const { getFormState } = useServerFunctions();
  const { addFieldRow, removeFieldRow, getDataByPath } = useForm();
  const { collectionSlug, docPermissions } = useDocumentInfo();
  const { t } = useTranslation();
  const started = useRef(false);
  const mounted = useRef(false);
  const aborter = useRef<AbortController | null>(null);

  useEffect(() => {
    mounted.current = true;
    const abortUnlessMountedAgain = () => {
      setTimeout(() => {
        if (!mounted.current) aborter.current?.abort();
      }, 0);
    };
    const cleanup = () => {
      mounted.current = false;
      abortUnlessMountedAgain();
    };
    const toastOnceMounted = (show: () => void, delay = 0) => {
      setTimeout(() => {
        if (mounted.current) show();
      }, delay);
    };
    if (started.current) return cleanup;
    started.current = true;
    if (!isStillAsked(props.templateId)) return cleanup;
    if (props.problem !== undefined) {
      const { problem } = props;
      toastOnceMounted(
        () => toast.error(t(`presetsPlugin:pageTemplates:${problem}` as never)),
        MOUNT_TOAST_DELAY
      );
      forgetTheTemplate();
      return cleanup;
    }
    const { name, rows, schemaPaths, skipped } = props;
    const controller = new AbortController();
    aborter.current = controller;
    const { signal } = controller;
    const build: BuildRowState = async (schemaPath, row) => {
      const built = (await getFormState({
        collectionSlug,
        data: row,
        docPermissions,
        docPreferences: NO_PREFERENCES,
        initialBlockData: row,
        mockRSCs: true,
        operation: "create",
        renderAllFields: false,
        schemaPath,
        signal,
        skipValidation: true,
      } as Parameters<typeof getFormState>[0])) as BuiltFormState;
      signal.throwIfAborted();
      if (!built.state) throw new Error(`No form state for "${schemaPath}"`);
      return built.state;
    };
    const form = {
      rowCount: (path: string) => getDataByPath<unknown[] | undefined>(path)?.length ?? 0,
      removeFieldRow,
      addFieldRow,
    };
    const apply = async () => {
      try {
        await applyRowsToForm(form, build, rows, schemaPaths);
        if (!mounted.current) return;
        toastOnceMounted(() => {
          toast.success(t("presetsPlugin:pageTemplates:applied" as never, { name }));
          if (skipped > 0) {
            toast.warning(t("presetsPlugin:pageTemplates:skipped" as never, { count: skipped }));
          }
        });
        forgetTheTemplate();
      } catch {
        if (!mounted.current || signal.aborted) return;
        toastOnceMounted(() => toast.error(t("presetsPlugin:pageTemplates:loadFailed" as never)));
        forgetTheTemplate();
      }
    };
    void apply();
    return cleanup;
  }, [
    addFieldRow,
    collectionSlug,
    docPermissions,
    getDataByPath,
    getFormState,
    props,
    removeFieldRow,
    t,
  ]);

  return null;
}
