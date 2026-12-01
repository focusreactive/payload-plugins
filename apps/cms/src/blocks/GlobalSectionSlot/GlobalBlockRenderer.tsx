import { draftMode } from "next/headers";

import { renderContentBlock } from "@/blocks/contentBlockComponents";
import { isPublishedGlobalBlock } from "@/collections/GlobalBlock/slots";
import { getPayloadClient, PAGE_RENDER_DEPTH } from "@/dal";
import { filterHiddenBlocks } from "@/lib/fields/section/filterHiddenBlocks";
import type { Locale } from "@/lib/types";
import type { EditedRows } from "@/lib/visualEditing/editedRows";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import type { GlobalBlock } from "@/payload-types";

const BLOCK_FIELD = "block";

export const GlobalBlockContent = ({
  editable = false,
  globalBlock,
}: {
  editable?: boolean;
  globalBlock: GlobalBlock;
}) => {
  const [inner] = filterHiddenBlocks(globalBlock.block);
  if (!inner) return null;

  const editedRows: EditedRows | undefined = editable
    ? {
        document: { collection: "globalBlock", id: globalBlock.id },
        ...(inner.id && { key: `${BLOCK_FIELD}.${inner.id}` }),
        path: `${BLOCK_FIELD}.${globalBlock.block.indexOf(inner)}`,
      }
    : undefined;

  return renderContentBlock(inner, inner.id ?? "global-section-inner", undefined, editedRows);
};

// Re-fetched because the page query spends one depth level on the slot, and inner blocks need the full depth.
export const GlobalBlockRenderer = async ({
  locale,
  referenceId,
}: {
  locale?: Locale;
  referenceId: number;
}) => {
  const { isEnabled: draft } = await draftMode();
  const resolvedLocale = await resolveLocale(locale);
  const payload = await getPayloadClient();

  const globalBlock = await payload.findByID({
    collection: "globalBlock",
    context: { visualEditing: draft },
    depth: PAGE_RENDER_DEPTH,
    disableErrors: true,
    draft,
    id: referenceId,
    locale: resolvedLocale,
    overrideAccess: true,
  });

  if (!globalBlock) return null;
  if (!draft && !isPublishedGlobalBlock(globalBlock)) return null;

  return <GlobalBlockContent editable={draft} globalBlock={globalBlock} />;
};
