"use client";

import { useConfig, useDocumentInfo, useForm, useOperation } from "@payloadcms/ui";
import type { ClientField } from "payload";
import { useCallback } from "react";

import { blockTypeOf } from "../lib/formRows.js";
import { resolveRowChain } from "../lib/resolveRowChain.js";
import type { FieldsPermissions, ResolveRowChainArgs, RowChain } from "../lib/resolveRowChain.js";

export type ResolveRowChain = (
  rowPath: string,
  getBlockType?: ResolveRowChainArgs["getBlockType"]
) => RowChain;

export const useDocumentEntity = () => {
  const { getEntityConfig } = useConfig();
  const { collectionSlug, globalSlug } = useDocumentInfo();
  return getEntityConfig({ collectionSlug, globalSlug });
};

export const useRowChainResolver = (): ResolveRowChain => {
  const { config } = useConfig();
  const { docPermissions } = useDocumentInfo();
  const operation = useOperation() ?? "update";
  const { disabled, getFields } = useForm();
  const entity = useDocumentEntity();
  const documentFields = (entity?.fields ?? []) as ClientField[];

  return useCallback(
    (rowPath, getBlockType = (row) => blockTypeOf(getFields(), row)): RowChain =>
      resolveRowChain({
        blocksMap: config.blocksMap,
        fields: documentFields,
        getBlockType,
        operation,
        permissions: docPermissions?.fields as FieldsPermissions,
        readOnly: disabled,
        rowPath,
      }),
    [config.blocksMap, disabled, docPermissions, documentFields, getFields, operation]
  );
};
