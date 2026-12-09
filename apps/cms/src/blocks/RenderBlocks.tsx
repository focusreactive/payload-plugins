import React, { Fragment } from "react";

import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import {
  visualEditingRow,
  visualEditingRows,
} from "@focus-reactive/payload-plugin-visual-editing/client";

import type { EditedRows } from "@/lib/visualEditing/editedRows";
import type { Page } from "@/payload-types";

import { HIDDEN_FIELD_NAME } from "@/lib/fields/section/constants";
import { filterHiddenBlocks } from "@/lib/fields/section/filterHiddenBlocks";

import { renderContentBlock } from "./contentBlockComponents";
import { sectionLabelOf } from "./sectionLabels";
import { GlobalSectionSlotBlockComponent } from "./GlobalSectionSlot/Component";

const BLOCKS_FIELD = "blocks";

const ROOM_FOR_THE_FIRST_SECTION = "min-h-40";

const HIDDEN_SECTION =
  "mx-auto my-2 max-w-screen-xl rounded border border-dashed border-current px-4 py-3 text-sm opacity-60";

export const RenderBlocks: React.FC<{
  blocks: Page["blocks"][0][];
  editedDocument?: PageDocument;
  showsHiddenSections?: boolean;
  locale?: string;
}> = (props) => {
  const { blocks, editedDocument, locale, showsHiddenSections = false } = props;

  const visibleBlocks = filterHiddenBlocks(blocks);
  const isHiddenShown = editedDocument !== undefined && showsHiddenSections;
  const shownBlocks = isHiddenShown ? (blocks ?? []) : visibleBlocks;
  const hasBlocks = shownBlocks.length > 0;

  if (!hasBlocks && !editedDocument) {
    return null;
  }

  const sections = (
    <Fragment>
      {shownBlocks.map((block, index) => {
        if (isHiddenShown && editedDocument && block.id && block[HIDDEN_FIELD_NAME] === true) {
          return (
            <div
              key={block.id}
              {...visualEditingRow(editedDocument, BLOCKS_FIELD, block.id, { hidden: true })}
              className={HIDDEN_SECTION}
            >
              Hidden section: {sectionLabelOf(block.blockType, locale)}
            </div>
          );
        }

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
          ...(block.id && { key: `${BLOCKS_FIELD}.${block.id}` }),
          path: `${BLOCKS_FIELD}.${blocks.indexOf(block)}`,
        };

        return renderContentBlock(block, index, rowAttrs, editedRows);
      })}
    </Fragment>
  );

  if (!editedDocument) {
    return sections;
  }

  return (
    <div
      {...visualEditingRows(editedDocument, BLOCKS_FIELD)}
      className={hasBlocks || !showsHiddenSections ? undefined : ROOM_FOR_THE_FIRST_SECTION}
    >
      {sections}
    </div>
  );
};
