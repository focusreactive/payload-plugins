import { CircleCheck, Trash2, Undo2 } from "lucide-react";
import { ConfirmationModal, toast, useModal, useTranslation } from "@payloadcms/ui";
import { IconButton } from "../IconButton";
import { useCommentsFilter } from "../../providers/CommentsFilterProvider";
import { DELETE_MODAL_SLUG_PREFIX } from "../../constants";

interface Props {
  commentId: number;
  isResolved: boolean;
  canDelete: boolean;
  canResolve: boolean;
  onResolve: () => void;
  onDelete: () => void;
}

export function ToolsPanel({
  commentId,
  isResolved,
  canDelete,
  canResolve,
  onDelete,
  onResolve,
}: Props) {
  const deleteModalSlug = `${DELETE_MODAL_SLUG_PREFIX}${commentId}`;

  const { t } = useTranslation();
  const { openModal } = useModal();
  const { filters } = useCommentsFilter();

  if (!(canDelete || canResolve)) return null;

  return (
    <>
      <div className="absolute top-3 right-3 flex bg-(--theme-elevation-0) p-1 border rounded-md border-(--theme-elevation-100) opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto">
        {canResolve && (
          <IconButton
            onClick={() => {
              onResolve();

              if (!isResolved && !filters.showResolved) {
                toast.success(t("comments:commentResolved" as never) ?? "Comment resolved");
              }
            }}
            title={
              isResolved
                ? (t("comments:reopen" as never) ?? "Reopen")
                : (t("comments:resolve" as never) ?? "Resolve")
            }
          >
            {isResolved ? <Undo2 size={16} /> : <CircleCheck size={16} />}
          </IconButton>
        )}

        {canDelete && (
          <IconButton
            onClick={() => openModal(deleteModalSlug)}
            title={t("comments:delete" as never) ?? "Delete"}
          >
            <Trash2 size={16} />
          </IconButton>
        )}
      </div>

      <ConfirmationModal
        modalSlug={deleteModalSlug}
        heading={t("comments:deleteComment:heading" as never)}
        body={t("comments:deleteComment:body" as never)}
        confirmingLabel={t("comments:deleteComment:confirming" as never)}
        confirmLabel={t("comments:deleteComment:confirm" as never)}
        cancelLabel={t("comments:deleteComment:cancel" as never)}
        onConfirm={onDelete}
      />
    </>
  );
}
