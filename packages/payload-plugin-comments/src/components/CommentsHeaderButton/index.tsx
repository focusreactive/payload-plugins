"use client";

import { Button, useLocale, useTranslation } from "@payloadcms/ui";
import { Bell } from "lucide-react";
import { useCommentsDrawer } from "../../providers/CommentsDrawerProvider";
import { commentAction } from "../commentAction";
import { UnreadBadge } from "./UnreadBadge";
import { useUnreadMentionsCountQuery } from "../../api/queries/useUnreadMentionsCountQuery";
import { useComments } from "../../providers/CommentsProvider";
import { useCapabilities } from "../../api/queries/useCapabilitiesQuery";

export function CommentsHeaderButton() {
  const { open } = useCommentsDrawer();
  const { t } = useTranslation();
  const { mode, collectionSlug, documentId, globalSlug } = useComments();
  const { code: locale } = useLocale();
  const { data } = useUnreadMentionsCountQuery({
    mode,
    collectionSlug,
    documentId,
    globalSlug,
    locale,
  });

  const { view: canView } = useCapabilities();
  const count = data?.count ?? 0;

  if (!canView) return null;

  return (
    <Button
      {...commentAction}
      onClick={() => open()}
      aria-label={t("comments:openCommentsAria" as never)}
      className="relative"
      icon={
        <>
          <Bell />
          {count > 0 && <UnreadBadge count={count} />}
        </>
      }
    />
  );
}
