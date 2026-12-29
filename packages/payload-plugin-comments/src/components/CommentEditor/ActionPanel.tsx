import { commentAction } from "../commentAction";
import { Button, useTranslation } from "@payloadcms/ui";
import { cn } from "../../utils/general/cn";

interface Props {
  className?: string;
  onMention: () => void;
  onAddComment: () => void;
}

export function ActionPanel({ className, onMention, onAddComment }: Props) {
  const { t } = useTranslation();
  return (
    <div className={cn("frcomments-actions flex justify-end pt-2", className)}>
      <Button
        {...commentAction}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onMention}
      >
        Mention user
      </Button>
      <Button {...commentAction} buttonStyle="primary" onClick={onAddComment}>
        {t("comments:comment" as never)}
      </Button>
    </div>
  );
}
