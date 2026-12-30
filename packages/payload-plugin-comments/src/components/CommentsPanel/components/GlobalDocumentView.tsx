"use client";

import type { Comment } from "../../../types";
import { useComments } from "../../../providers/CommentsProvider";
import { groupCommentsByFieldPath } from "../utils/groupCommentsByFieldPath";
import { FieldGroupSection } from "./FieldGroupSection";

interface Props {
  comments: Comment[];
  linked?: Comment;
  userId: number | null;
  className: string;
}

export function GlobalDocumentView({ comments, userId, className, linked }: Props) {
  const { globalSlug } = useComments();

  const fields = groupCommentsByFieldPath(comments);

  return (
    <div className={className}>
      <FieldGroupSection
        fields={fields}
        linked={linked}
        userId={userId}
        globalSlug={globalSlug ?? undefined}
      />
    </div>
  );
}
