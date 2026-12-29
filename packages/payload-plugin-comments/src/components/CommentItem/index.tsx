"use client";

import { startTransition, useEffect, useRef } from "react";
import { useTranslation } from "@payloadcms/ui";
import { CircleCheck } from "lucide-react";
import { cn } from "../../utils/general/cn";
import type { Comment } from "../../types";
import { useComments } from "../../providers/CommentsProvider";
import { renderCommentText } from "../../utils/comment/renderCommentText";
import { resolveUsername } from "../../utils/user/resolveUsername";
import { DRAWER_OPENING_TIME, FALLBACK_DELETED_USERNAME, FALLBACK_USERNAME } from "../../constants";
import { ToolsPanel } from "./ToolsPanel";
import { useRelativeDate } from "../../hooks/useRelativeDate";
import { Avatar } from "../Avatar";
import { StrikethoroughOverlay } from "./StrikethoroughOverlay";
import { useIsCommentUnread } from "../../utils/comment/useIsCommentUnread";
import { useObserveCommentRead } from "../../utils/comment/useObserveCommentRead";
import { useCapabilities } from "../../api/queries/useCapabilitiesQuery";

interface Props {
  comment: Comment;
  linked?: boolean;
  currentUserId: number | null;
}

export function CommentItem({ comment, currentUserId, linked }: Props) {
  const { resolveComment, removeComment, usernameFieldPath } = useComments();
  const { t } = useTranslation();
  const createdAtRelativeDate = useRelativeDate(comment.createdAt);
  const isUnread = useIsCommentUnread(comment, currentUserId);
  const can = useCapabilities();

  const contentRef = useRef<HTMLParagraphElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!linked) return;
    const timer = setTimeout(() => {
      rootRef.current?.scrollIntoView({ block: "center" });
      rootRef.current?.focus({ preventScroll: true });
    }, DRAWER_OPENING_TIME);
    return () => clearTimeout(timer);
  }, [linked, comment.id]);

  const deletedUserLabel = t("comments:deletedUser" as never) ?? FALLBACK_DELETED_USERNAME;
  const mentionDeletedSuffix = t("comments:mentionDeletedSuffix" as never) ?? "(deleted)";
  const unknownLabel = t("comments:unknownAuthor" as never) ?? FALLBACK_USERNAME;
  const narrowedAuthor = typeof comment.author === "object" ? comment.author : null;
  const authorName = comment.author
    ? resolveUsername(narrowedAuthor, usernameFieldPath, unknownLabel)
    : deletedUserLabel;

  const isResolved = comment.isResolved ?? false;
  const authorId =
    comment.author && typeof comment.author === "object" && "id" in comment.author
      ? comment.author.id
      : null;
  const isOwn = currentUserId !== null && authorId === currentUserId;
  const canDelete = isOwn ? can.comment : can.moderate;

  const renderedText = renderCommentText({
    text: comment.text,
    mentions: comment.mentions,
    currentUserId,
    usernameFieldPath,
    fallbackDeletedUsername: deletedUserLabel,
    mentionDeletedSuffix,
  });

  useObserveCommentRead({ ref: rootRef, commentId: comment.id, enabled: isUnread });

  const handleToggleResolve = () => {
    startTransition(async () => {
      await resolveComment(comment.id, !isResolved);
    });
  };

  const handleDelete = () => {
    startTransition(async () => {
      await removeComment(comment.id);
    });
  };

  return (
    <div
      ref={rootRef}
      tabIndex={linked ? -1 : undefined}
      className={cn(
        "group relative",
        linked &&
          "outline-2 outline-offset-4 outline-(--theme-elevation-600) rounded-(--style-radius-s)"
      )}
    >
      {linked && (
        <div className="text-[13px] font-semibold mb-2">{t("comments:linkedComment" as never)}</div>
      )}
      <div className="flex gap-2.5 items-start">
        <Avatar
          user={narrowedAuthor}
          usernameFieldPath={usernameFieldPath}
          fallbackName={comment.author ? unknownLabel : deletedUserLabel}
        />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-semibold text-[13px] text-(--theme-text) truncate">
              {authorName}
            </span>

            {isResolved && (
              <CircleCheck
                size={14}
                className="text-(--theme-success-500) shrink-0"
                aria-label={t("comments:resolved" as never)}
              />
            )}

            <span className="text-[11px] text-(--theme-elevation-450) shrink-0">
              {createdAtRelativeDate}
            </span>
            <span
              className={cn(
                "block aspect-square w-2 bg-(--theme-success-500) rounded-full opacity-0 transition-opacity duration-300 ease-in-out",
                isUnread && "opacity-100"
              )}
            ></span>
          </div>

          <p
            ref={contentRef}
            className={cn(
              "relative m-0 text-[13px] text-(--theme-text) leading-normal whitespace-pre-wrap wrap-break-word transition-opacity motion-reduce:transition-none",
              isResolved && !linked && "opacity-60"
            )}
          >
            {isResolved && (
              <del style={{ textDecoration: "none" }} dateTime={comment.resolvedAt ?? undefined}>
                {renderedText}
              </del>
            )}
            {!isResolved && renderedText}

            <StrikethoroughOverlay isResolved={isResolved} contentRef={contentRef} />
          </p>
        </div>
      </div>

      <ToolsPanel
        commentId={comment.id}
        isResolved={isResolved}
        canDelete={canDelete}
        canResolve={can.resolve}
        onDelete={handleDelete}
        onResolve={handleToggleResolve}
      />
    </div>
  );
}
