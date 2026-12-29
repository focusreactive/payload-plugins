"use client";

import { useAuth, useLocale, useTranslation } from "@payloadcms/ui";
import { cn } from "../../utils/general/cn";
import { useComments } from "../../providers/CommentsProvider";
import { useCommentsQuery } from "../../api/queries/useCommentsQuery";
import { DocumentView } from "./components/DocumentView";
import { GlobalView } from "./components/GlobalView";
import { GlobalDocumentView } from "./components/GlobalDocumentView";
import { useScrollToTargetFieldGroup } from "./hooks/useScrollToTargetFieldGroup";
import { filterCommentsByLocale } from "../../utils/comment/filterCommentsByLocale";
import { applyCommentFilters } from "../../utils/comment/applyCommentFilters";
import { useCommentsFilter } from "../../providers/CommentsFilterProvider";

interface Props {
  className: string;
  linkedId?: number | null;
}

export const CommentsPanel = ({ className, linkedId }: Props) => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { code: currentLocale } = useLocale();
  const { filters } = useCommentsFilter();

  const { mode, queryContext } = useComments();
  const { data: allComments = [], isLoading } = useCommentsQuery(queryContext);

  const userId = (user?.id as number) ?? null;
  const localeFilteredComments = filterCommentsByLocale(allComments, currentLocale);
  const linked = localeFilteredComments.find((comment) => comment.id === linkedId);
  const visibleComments = applyCommentFilters(localeFilteredComments, filters, userId);
  if (linked && !visibleComments.includes(linked)) visibleComments.push(linked);

  useScrollToTargetFieldGroup();

  if (isLoading && allComments.length === 0) {
    return (
      <div
        className={cn(className, "text-(--theme-elevation-450) text-[13px] text-center py-6 m-0")}
      >
        {t("comments:loadingComments" as never)}
      </div>
    );
  }

  if (mode !== "global") {
    const View = mode === "document" ? DocumentView : GlobalDocumentView;
    return (
      <>
        {linkedId && !linked && <p role="status">{t("comments:unavailableComment" as never)}</p>}
        <View
          comments={visibleComments}
          userId={userId}
          className={cn(className)}
          linked={linked}
        />
      </>
    );
  }

  return <GlobalView comments={visibleComments} userId={userId} className={cn(className)} />;
};
