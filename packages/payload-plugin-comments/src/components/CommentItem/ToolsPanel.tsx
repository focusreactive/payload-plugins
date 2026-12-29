import { Button, ConfirmationModal, toast, useModal, useTranslation } from "@payloadcms/ui";
import { commentAction } from "../commentAction";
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
      <div className="frcomments-actions flex justify-end mt-2">
        {canResolve && (
          <Button
            {...commentAction}
            onClick={() => {
              onResolve();

              if (!isResolved && !filters.showResolved) {
                toast.success(t("comments:commentResolved" as never) ?? "Comment resolved");
              }
            }}
          >
            {isResolved
              ? (t("comments:reopen" as never) ?? "Reopen")
              : (t("comments:resolve" as never) ?? "Resolve")}
          </Button>
        )}

        {canDelete && (
          <Button {...commentAction} onClick={() => openModal(deleteModalSlug)}>
            {t("comments:delete" as never) ?? "Delete"}
          </Button>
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
