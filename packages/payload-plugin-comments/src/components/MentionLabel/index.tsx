import { cn } from "../../utils/general/cn";

interface Props {
  name: string;
  isSelf: boolean;
  isDeleted?: boolean;
  deletedSuffix?: string;
}

export function MentionLabel({ name, isSelf, isDeleted, deletedSuffix = "(deleted)" }: Props) {
  return (
    <span
      className={cn(
        "font-medium rounded-sm px-0.5",
        isDeleted
          ? "bg-(--theme-elevation-100) text-(--theme-elevation-800)"
          : isSelf
            ? "bg-(--theme-warning-100) text-(--theme-warning-800)"
            : "bg-(--theme-success-100) text-(--theme-success-800)"
      )}
    >
      @{name}
      {isDeleted ? ` ${deletedSuffix}` : ""}
    </span>
  );
}
