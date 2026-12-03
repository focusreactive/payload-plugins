import { renderContentBlock } from "@/blocks/contentBlockComponents";
import { isPublishedGlobalBlock } from "@/collections/GlobalBlock/slots";
import { getSite, getSiteReader, PAGE_RENDER_DEPTH } from "@/dal";
import { filterHiddenBlocks } from "@/lib/fields/section/filterHiddenBlocks";
import type { Locale } from "@/lib/types";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { GlobalBlock } from "@/payload-types";

export const GlobalBlockContent = ({ globalBlock }: { globalBlock: GlobalBlock }) => {
  const [inner] = filterHiddenBlocks(globalBlock.block);
  if (!inner) return null;

  return renderContentBlock(inner, inner.id ?? "global-section-inner");
};

// Re-fetched because the page query spends one depth level on the slot, and inner blocks need the full depth.
export const GlobalBlockRenderer = async ({
  locale,
  referenceId,
}: {
  locale?: Locale;
  referenceId: number;
}) => {
  const { draft, user } = await getSiteReader();
  const resolvedLocale = await resolveLocale(locale);
  const globalBlock = await (
    await getSite()
  ).findByIDOrNull({
    collection: "globalBlock",
    context: { visualEditing: draft },
    depth: PAGE_RENDER_DEPTH,
    draft,
    id: referenceId,
    locale: resolvedLocale,
    user,
  });

  if (!globalBlock) return null;
  if (!draft && !isPublishedGlobalBlock(globalBlock)) return null;

  return <GlobalBlockContent globalBlock={globalBlock} />;
};
