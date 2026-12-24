import { liveRichTextOf } from "@focus-reactive/payload-plugin-visual-editing/client";

import { resolveLocale } from "@/lib/utils/resolveLocale";

import { RichTextBody, type RichTextProps } from "./Body";
import { LiveBody } from "./LiveBody";

export const RichText = async ({ content, className, variant }: RichTextProps) => {
  if (!content) {
    return null;
  }

  const locale = await resolveLocale();
  const body = (
    <RichTextBody content={content} className={className} locale={locale} variant={variant} />
  );
  const liveRichText = liveRichTextOf(content);
  if (!liveRichText) {
    return body;
  }

  return (
    <LiveBody {...liveRichText} options={{ className, locale, variant }}>
      {body}
    </LiveBody>
  );
};
