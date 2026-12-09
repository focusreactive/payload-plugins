import type { EditSession, EditSessionOptions } from "../richTextEditor.js";
import type { EditorSelection } from "./pageEditor.js";
import type { Toolbar } from "./toolbar.js";

import { ACCENT_VAR, DEFAULT_ACCENT } from "../../overlay/constants.js";
import { ADDED_LINE_STYLE, DATA_VE_EDITED_ATTR } from "../richTextTwin.js";
import { addEditingStyle, DATA_VE_EDITING_ATTR } from "../textEditing.js";
import {
  createPageEditor,
  ITALIC_CLASS,
  STRIKETHROUGH_CLASS,
  UNDERLINE_CLASS,
  UNDERLINE_STRIKETHROUGH_CLASS,
} from "./pageEditor.js";
import { DATA_VE_OPAQUE_SELECTED_ATTR } from "./opaqueNode.js";
import { lookOf } from "./renderedLook.js";
import { createToolbar } from "./toolbar.js";

const STYLE_ID = "ve-rich-text-editing-style";
const DATA_VE_RICH_TEXT_LOOK_ATTR = "data-ve-rich-text-look";
export const DATA_VE_BLOCK_TO_CHANGE_ATTR = "data-ve-block-to-change";
const EDITOR_ROLE = "textbox";
const SELECTED_PLACEHOLDER_STYLE = `[${DATA_VE_EDITING_ATTR}] [${DATA_VE_OPAQUE_SELECTED_ATTR}]{outline:2px solid var(${ACCENT_VAR}, ${DEFAULT_ACCENT});outline-offset:1px}`;
const TWIN_STYLE = `[${DATA_VE_EDITING_ATTR}][role="${EDITOR_ROLE}"]{outline:2px solid var(${ACCENT_VAR}, ${DEFAULT_ACCENT}) !important;outline-offset:2px !important}`;
const FORMAT_STYLE = `[${DATA_VE_EDITING_ATTR}] .${ITALIC_CLASS}{font-style:italic}[${DATA_VE_EDITING_ATTR}] .${UNDERLINE_CLASS}{text-decoration:underline}[${DATA_VE_EDITING_ATTR}] .${STRIKETHROUGH_CLASS}{text-decoration:line-through}[${DATA_VE_EDITING_ATTR}] .${UNDERLINE_STRIKETHROUGH_CLASS}{text-decoration:underline line-through}`;
const BLOCK_TO_CHANGE_STYLE = `[${DATA_VE_EDITING_ATTR}] [${DATA_VE_BLOCK_TO_CHANGE_ATTR}]{outline:1px dashed var(${ACCENT_VAR}, ${DEFAULT_ACCENT});outline-offset:2px;background-color:color-mix(in srgb, var(${ACCENT_VAR}, ${DEFAULT_ACCENT}) 10%, transparent)}`;
const IN_CAPTURE_PHASE = true;
const EVENTS_THAT_END_A_PRESS = ["pointerup", "pointercancel", "contextmenu"] as const;
const ATTRS_OF_AN_EDITOR: Readonly<Record<string, string>> = {
  "aria-multiline": "true",
  contenteditable: "true",
  role: EDITOR_ROLE,
  spellcheck: "false",
  [DATA_VE_EDITING_ATTR]: "",
};

const addFormatStyle = (doc: Document): void => {
  if (doc.querySelector(`#${STYLE_ID}`)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `${TWIN_STYLE}${FORMAT_STYLE}${SELECTED_PLACEHOLDER_STYLE}${BLOCK_TO_CHANGE_STYLE}${ADDED_LINE_STYLE}`;
  doc.head.append(style);
};

const showLookStyle = (doc: Document, style: string, rendered: Element | null): void => {
  const isEditedAgain = rendered?.closest(`[${DATA_VE_EDITED_ATTR}]`) != null;
  if (style === "" && isEditedAgain) return;
  const shown =
    doc.querySelector(`style[${DATA_VE_RICH_TEXT_LOOK_ATTR}]`) ?? doc.createElement("style");
  shown.setAttribute(DATA_VE_RICH_TEXT_LOOK_ATTR, "");
  shown.textContent = style;
  if (!shown.isConnected) doc.head.append(shown);
};

export function startEditSession({
  caret,
  formats,
  onCancel,
  onChange,
  onCommit,
  rendered,
  state,
  twin,
  t,
}: EditSessionOptions): EditSession | null {
  const doc = twin.ownerDocument;
  const win = doc.defaultView ?? window;
  const editedAttrs = new Map(
    Object.keys(ATTRS_OF_AN_EDITOR).map((name) => [name, twin.getAttribute(name)])
  );
  let shownSelection: EditorSelection | null = null;
  let toolbar: Toolbar | null = null;
  let markedBlocks: HTMLElement[] = [];
  let areBlocksShown = false;
  for (const [name, value] of Object.entries(ATTRS_OF_AN_EDITOR)) twin.setAttribute(name, value);

  const look = lookOf(rendered, state);
  let blocksToChange: (() => HTMLElement[]) | null = null;

  const markBlocksToChange = () => {
    for (const block of markedBlocks) block.removeAttribute(DATA_VE_BLOCK_TO_CHANGE_ATTR);
    markedBlocks = areBlocksShown && blocksToChange ? blocksToChange() : [];
    for (const block of markedBlocks) block.setAttribute(DATA_VE_BLOCK_TO_CHANGE_ATTR, "");
  };

  const showSelection = (selection: EditorSelection) => {
    shownSelection = selection;
    toolbar?.show(selection);
    markBlocksToChange();
  };

  const editLink = () => {
    if (!shownSelection || !toolbar) return;
    if (!shownSelection.hasText && !shownSelection.formats.link) return;
    toolbar.editLink();
  };

  const cancelUnlessAPopoverCloses = () => {
    if (!toolbar?.closePopover()) onCancel();
  };

  const editor = createPageEditor(
    twin,
    state,
    formats,
    {
      onCancel: cancelUnlessAPopoverCloses,
      onChange,
      onError: onCommit,
      onLinkKey: editLink,
      onToolbarKey: () => toolbar?.focus() ?? false,
      onSelection: showSelection,
    },
    look
  );
  if (!editor) {
    for (const [name, value] of editedAttrs) {
      if (value === null) twin.removeAttribute(name);
      else twin.setAttribute(name, value);
    }
    return null;
  }
  ({ blocksToChange } = editor);

  const shownToolbar = createToolbar(
    doc,
    formats,
    {
      field: () => twin.getBoundingClientRect(),
      link: () => editor.linkElement()?.getBoundingClientRect() ?? null,
      selection: () => editor.selectionRect(),
    },
    {
      onBlockType: (type) => editor.setBlockType(type),
      onBlocksShown: (isShown) => {
        areBlocksShown = isShown;
        markBlocksToChange();
      },
      onFormat: (format) => editor.toggleFormat(format),
      onLink: (link) => editor.setLink(link),
      onPopoverClosed: () => {
        twin.focus({ preventScroll: true });
        editor.restoreSelection();
        if (shownSelection) showSelection(shownSelection);
      },
    },
    t
  );
  toolbar = shownToolbar;

  const isOutside = (target: EventTarget | null): boolean =>
    target instanceof Node && !twin.contains(target) && !shownToolbar.host.contains(target);

  const commitOnPressOutside = (event: Event) => {
    if (isOutside(event.target)) onCommit();
  };

  const commitWhenFocusLeaves = (event: FocusEvent) => {
    if (isOutside(event.relatedTarget)) onCommit();
  };

  const { follow: followSelection, holdWhileSelecting, release: releaseToolbar } = shownToolbar;

  showLookStyle(doc, look.style ?? "", rendered);
  addEditingStyle(doc);
  addFormatStyle(doc);
  doc.addEventListener("pointerdown", commitOnPressOutside, IN_CAPTURE_PHASE);
  for (const type of EVENTS_THAT_END_A_PRESS) {
    doc.addEventListener(type, releaseToolbar, IN_CAPTURE_PHASE);
  }
  twin.addEventListener("pointerdown", holdWhileSelecting);
  twin.addEventListener("focusout", commitWhenFocusLeaves);
  win.addEventListener("scroll", followSelection, IN_CAPTURE_PHASE);
  win.addEventListener("resize", followSelection);
  twin.addEventListener("input", followSelection);
  twin.focus({ preventScroll: true });
  editor.placeCaret(caret);
  if (!shownSelection) showSelection(editor.shownSelection());

  return {
    end() {
      doc.removeEventListener("pointerdown", commitOnPressOutside, IN_CAPTURE_PHASE);
      for (const type of EVENTS_THAT_END_A_PRESS) {
        doc.removeEventListener(type, releaseToolbar, IN_CAPTURE_PHASE);
      }
      twin.removeEventListener("pointerdown", holdWhileSelecting);
      twin.removeEventListener("focusout", commitWhenFocusLeaves);
      win.removeEventListener("scroll", followSelection, IN_CAPTURE_PHASE);
      win.removeEventListener("resize", followSelection);
      twin.removeEventListener("input", followSelection);
      areBlocksShown = false;
      markBlocksToChange();
      editor.destroy();
      shownToolbar.remove();
    },
  };
}
