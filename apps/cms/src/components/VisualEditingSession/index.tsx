"use client";

import type React from "react";

import { VisualEditing } from "@focus-reactive/payload-plugin-visual-editing/client";

import { PreviewLinks } from "@/components/shared/Link/previewLinks";

import { renderNewRow } from "./renderNewRow";
import { useCoalescedRouterRefresh } from "./useCoalescedRouterRefresh";

const loadRichTextEditor = () => import("@focus-reactive/payload-plugin-visual-editing/rich-text");

const renderRow = async (row: unknown): Promise<React.ReactNode> => {
  const rendered = await renderNewRow(row);
  return rendered.ok ? rendered.data : null;
};

export const VisualEditingSession: React.FC<{
  children: React.ReactNode;
  isEditorSignedIn: boolean;
}> = ({ children, isEditorSignedIn }) => {
  const requestRefresh = useCoalescedRouterRefresh();

  return (
    <VisualEditing.Provider
      available
      framedOnly={!isEditorSignedIn}
      instantPreview
      inlineEditing
      adminBasePath="/admin"
      onEdited={requestRefresh}
      onSave={requestRefresh}
      renderRow={renderRow}
      richTextEditor={loadRichTextEditor}
    >
      <PreviewLinks>{children}</PreviewLinks>
    </VisualEditing.Provider>
  );
};
