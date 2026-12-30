"use client";

import { useRef, useEffect } from "react";
import { useTranslation } from "@payloadcms/ui";
import type { Comment } from "../../../types/comment";
import { CollapsibleGroup, type CollapsibleGroupHandle } from "./CollapsibleGroup";
import { CommentItem } from "../../CommentItem";
import { createCollapsibleGroupKey } from "../utils/createCollapsibleGroupKey";
import { resolveFieldLabel } from "../utils/resolveFieldLabel";
import { useComments } from "../../../providers/CommentsProvider";
import { CommentEditor, type CommentEditorHandle } from "../../CommentEditor";
import { useCommentsDrawer } from "../../../providers/CommentsDrawerProvider";
import { useFieldLabelsQuery } from "../../../api/queries/useFieldLabelsQuery";
import { DRAWER_OPENING_TIME } from "../../../constants";
import { useCapabilities } from "../../../api/queries/useCapabilitiesQuery";

interface Props {
  fields: Map<string | null, Comment[]>;
  linked?: Comment;
  userId: number | null;
  collectionSlug?: string;
  documentId?: number;
  globalSlug?: string;
}

export function FieldGroupSection({
  fields,
  linked,
  userId,
  collectionSlug,
  documentId,
  globalSlug,
}: Props) {
  const { t } = useTranslation();
  const { queryContext } = useComments();
  const { data: fieldLabelRegistry = {} } = useFieldLabelsQuery(queryContext);
  const { pendingField } = useCommentsDrawer();
  const { comment: canComment } = useCapabilities();
  const editorRef = useRef<CommentEditorHandle | null>(null);
  const pendingFieldCollapsibleGroup = useRef<CollapsibleGroupHandle | null>(null);

  const linkedGroup = useRef<CollapsibleGroupHandle | null>(null);
  useEffect(() => {
    linkedGroup.current?.open();
  }, [linked?.id]);

  const generalComments = fields.get(null) ?? [];
  const fieldEntries = [...fields.entries()].filter(
    (entry): entry is [string, Comment[]] => entry[0] !== null
  );

  const allEntries: [string, Comment[]][] = [
    ...fieldEntries,
    ...(pendingField && !fields.has(pendingField.path)
      ? [[pendingField.path, []] as [string, Comment[]]]
      : []),
  ];

  useEffect(() => {
    if (!pendingField) return;

    pendingFieldCollapsibleGroup.current?.open();

    const id = setTimeout(() => editorRef.current?.focus(), DRAWER_OPENING_TIME);

    return () => clearTimeout(id);
  }, [pendingField]);

  return (
    <>
      <CollapsibleGroup
        groupKey={createCollapsibleGroupKey({
          collectionSlug,
          documentId,
          globalSlug,
          fieldPath: null,
        })}
        ref={linked && !linked.fieldPath ? linkedGroup : undefined}
        label={t("comments:general" as never)}
        count={generalComments.length}
        level="field"
      >
        <div className="flex flex-col gap-3">
          {generalComments.map((comment) => (
            <CommentItem
              key={comment.id}
              linked={linked?.id === comment.id}
              comment={comment}
              currentUserId={userId}
            />
          ))}

          {canComment && (
            <CommentEditor
              className={
                generalComments.length > 0
                  ? "pt-3 border-t border-(--theme-elevation-100)"
                  : undefined
              }
              placeholder={generalComments.length > 0 ? t("comments:reply" as never) : undefined}
              fieldPath={null}
              collectionSlug={collectionSlug}
              documentId={documentId}
              globalSlug={globalSlug}
            />
          )}
        </div>
      </CollapsibleGroup>

      {allEntries.map(([fieldPath, fieldComments]) => {
        const isPending = pendingField?.path === fieldPath;

        return (
          <CollapsibleGroup
            key={fieldPath}
            fieldPath={fieldPath}
            ref={
              isPending
                ? pendingFieldCollapsibleGroup
                : linked?.fieldPath === fieldPath
                  ? linkedGroup
                  : undefined
            }
            groupKey={createCollapsibleGroupKey({
              collectionSlug,
              documentId,
              globalSlug,
              fieldPath,
            })}
            label={
              isPending
                ? pendingField.label
                : resolveFieldLabel({
                    registry: fieldLabelRegistry,
                    collectionSlug,
                    documentId,
                    globalSlug,
                    fieldPath,
                  })
            }
            count={fieldComments.length}
            level="field"
          >
            <div className="flex flex-col gap-3">
              {fieldComments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  linked={linked?.id === comment.id}
                  comment={comment}
                  currentUserId={userId}
                />
              ))}

              {canComment && (
                <CommentEditor
                  className={
                    fieldComments.length > 0
                      ? "pt-3 border-t border-(--theme-elevation-100)"
                      : undefined
                  }
                  placeholder={fieldComments.length > 0 ? t("comments:reply" as never) : undefined}
                  ref={isPending ? editorRef : undefined}
                  fieldPath={fieldPath}
                  collectionSlug={collectionSlug}
                  documentId={documentId}
                  globalSlug={globalSlug}
                />
              )}
            </div>
          </CollapsibleGroup>
        );
      })}
    </>
  );
}
