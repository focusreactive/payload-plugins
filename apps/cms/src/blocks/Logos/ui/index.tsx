import { cn } from "@/components/utils";
import { Eyebrow } from "@/components/Eyebrow";
import LogoItem from "./LogoItem";
import { AlignVariant } from "./types";
import type { ILogosProps } from "./types";

export function Logos({ items, alignVariant, label }: ILogosProps) {
  const align = alignVariant ?? AlignVariant.Center;

  return (
    <div className="flex flex-col items-center gap-10">
      {label ? (
        <Eyebrow tone="muted" size="sm" className="text-overline">
          {label}
        </Eyebrow>
      ) : null}

      <div
        className={cn(
          "flex flex-wrap items-center gap-x-[clamp(28px,5vw,64px)] gap-y-6 sm:gap-y-8",
          {
            "justify-center": align === AlignVariant.Center,
            "justify-end": align === AlignVariant.Right,
            "justify-start": align === AlignVariant.Left,
          }
        )}
      >
        {items.map((item, i) => (
          <div
            key={i}
            className={cn(
              "h-6 opacity-50 brightness-0 invert transition-opacity",
              "motion-safe:duration-200 motion-safe:[transition-timing-function:var(--ease-out)]",
              "hover:opacity-100",
              "sm:h-7.5"
            )}
            {...item.rowAttrs}
          >
            <LogoItem {...item} />
          </div>
        ))}
      </div>
    </div>
  );
}
