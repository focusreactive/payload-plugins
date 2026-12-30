"use client";

import { useImperativeHandle, type ReactNode, type RefObject } from "react";
import { Button } from "@payloadcms/ui";
import { commentAction } from "../../commentAction";
import { ChevronDown } from "lucide-react";
import { cva } from "class-variance-authority";
import { useCollapseState } from "../hooks/useCollapseState";
import { cn } from "../../../utils/general/cn";

export interface CollapsibleGroupHandle {
  open: () => void;
  toggle: () => void;
}

interface CollapsibleGroupProps {
  groupKey: string;
  fieldPath?: string;
  label: string;
  count?: number;
  children: ReactNode;
  level: "collection" | "document" | "field";
  ref?: RefObject<CollapsibleGroupHandle | null>;
}

const collapsibleGroupVariants = {
  childWrapper: cva("", {
    variants: {
      level: {
        collection: "border-l-2 border-(--theme-elevation-100) pl-3",
        document: "border-l-2 border-(--theme-elevation-100) pl-3",
        field: "pt-3",
      },
    },
  }),
};

export function CollapsibleGroup({
  groupKey,
  fieldPath,
  label,
  count,
  children,
  level,
  ref,
}: CollapsibleGroupProps) {
  const [isCollapsed, toggle, open] = useCollapseState(groupKey);

  useImperativeHandle(ref, () => ({
    open,
    toggle,
  }));

  return (
    <div data-field-path={fieldPath ?? null}>
      <Button
        {...commentAction}
        buttonStyle="subtle"
        onClick={toggle}
        extraButtonProps={{ "aria-expanded": !isCollapsed }}
        className="frcomments-toggle"
      >
        <span className="flex items-center gap-2">
          <span className="truncate">{label}</span>
          {count !== undefined && count > 0 && (
            <span className="text-[12px] text-(--theme-elevation-500) tabular-nums">{count}</span>
          )}

          <ChevronDown
            className={cn(
              "shrink-0 w-4 h-4 text-(--theme-elevation-450) transition-transform duration-150",
              isCollapsed && "-rotate-90"
            )}
          />
        </span>
      </Button>

      {!isCollapsed && (
        <div className={collapsibleGroupVariants.childWrapper({ level })}>{children}</div>
      )}
    </div>
  );
}
