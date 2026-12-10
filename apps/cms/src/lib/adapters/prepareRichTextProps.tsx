import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical";
import { AlignVariant } from "@/components/richText/types";
import type { IRichTextProps } from "@/components/richText/types";
import React from "react";

import type { ProseVariant } from "@/components/richText/proseVariants";
import { RichText } from "@/components/shared";

export function prepareRichTextProps(
  content: SerializedEditorState | null | undefined,
  align: AlignVariant = AlignVariant.Left,
  removeInnerMargins = false,
  variant?: ProseVariant
): IRichTextProps {
  return {
    alignVariant: align,
    removeInnerMargins,
    richText: content ? <RichText content={content} variant={variant} /> : null,
  };
}
