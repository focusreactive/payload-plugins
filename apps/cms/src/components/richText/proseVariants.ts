import type { VariantProps } from "class-variance-authority";
import { cva } from "@/components/utils";

const variant = {
  default: "",
  copy: "prose-copy",
  content: "prose-content",
  card: "prose-card",
} as const;

export const proseVariants = cva("prose max-w-full", {
  variants: { variant },
  defaultVariants: {
    variant: "default",
  },
});

export type ProseVariant = NonNullable<VariantProps<typeof proseVariants>["variant"]>;

export const isProseVariant = (value: unknown): value is ProseVariant =>
  typeof value === "string" && Object.hasOwn(variant, value);
