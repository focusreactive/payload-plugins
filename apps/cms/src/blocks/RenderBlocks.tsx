import React, { Fragment } from "react";

import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { visualEditingRow } from "@focus-reactive/payload-plugin-visual-editing/client";

import type { EditedRows } from "@/lib/visualEditing/editedRows";
import type { Page } from "@/payload-types";

import { filterHiddenBlocks } from "@/lib/fields/section/filterHiddenBlocks";

import { renderContentBlock } from "./contentBlockComponents";
import { GlobalSectionSlotBlockComponent } from "./GlobalSectionSlot/Component";

const BLOCKS_FIELD = "blocks";

export const RenderBlocks: React.FC<{
  blocks: Page["blocks"][0][];
  editedDocument?: PageDocument;
}> = (props) => {
  const { blocks, editedDocument } = props;

  const visibleBlocks = filterHiddenBlocks(blocks);
  const hasBlocks = visibleBlocks.length > 0;

  if (!hasBlocks) {
    return null;
  }

  return (
    <Fragment>
      {visibleBlocks.map((block, index) => {
        const rowAttrs =
          editedDocument && block.id
            ? visualEditingRow(editedDocument, BLOCKS_FIELD, block.id)
            : undefined;

        if (block.blockType === "globalSectionSlot") {
          const slot = <GlobalSectionSlotBlockComponent key={index} {...block} />;
          return rowAttrs ? (
            <div key={index} {...rowAttrs}>
              {slot}
            </div>
          ) : (
            slot
          );
        }

        const editedRows: EditedRows | undefined = editedDocument && {
          document: editedDocument,
          path: `${BLOCKS_FIELD}.${blocks.indexOf(block)}`,
        };

        return renderContentBlock(block, index, rowAttrs, editedRows);
      })}
    </Fragment>
  );
};
