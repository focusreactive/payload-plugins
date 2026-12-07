import type { VeRichTextFormats } from "../../../shared/richText/formats.js";
import type { BlockType, ShownLink, TextFormat } from "./formatting.js";
import type { IconName } from "./icons.js";
import type { EditorSelection } from "./pageEditor.js";

import { isAllowedLinkUrl, linkUrlOf } from "../../../shared/richText/linkUrls.js";
import { DATA_VE_LAYER_ATTR } from "../../overlay/constants.js";
import { zoomOf } from "../../overlay/zoom.js";
import { DATA_VE_TOGGLE_ATTR } from "../../toggle.js";
import { blockTypesOf, PARAGRAPH, textFormatsOf } from "./formatting.js";
import { ICONS } from "./icons.js";
import { TOOLBAR_STYLE } from "./toolbarStyle.js";

export type ToolbarEvents = {
  onFormat(format: TextFormat): void;
  onBlockType(type: BlockType): void;
  onLink(link: ShownLink | null): void;
  onPopoverClosed(): void;
  onBlocksShown(isShown: boolean): void;
};

export type ToolbarAnchors = {
  selection(): DOMRect | null;
  field?(): DOMRect | null;
  link(): DOMRect | null;
};

export interface Toolbar {
  readonly host: HTMLElement;
  show(selection: EditorSelection): void;
  follow(): void;
  holdWhileSelecting(): void;
  release(): void;
  editLink(): void;
  isEditingLink(): boolean;
  closePopover(): boolean;
  focus(): boolean;
  remove(): void;
}

export const DATA_VE_RICH_TEXT_TOOLBAR_ATTR = "data-ve-rich-text-toolbar";

export const ACTION_ATTR = "data-action";
export const BLOCK_TYPE_ATTR = "data-block-type";
export const LINK_ACTION = "link";
export const BLOCK_TYPE_ACTION = "block-type";
export const EDIT_LINK_ACTION = "edit-link";
export const REMOVE_LINK_ACTION = "remove-link";
export const SAVE_LINK_ACTION = "save-link";

export const BLOCK_LABELS: Readonly<Record<BlockType, string>> = {
  bullet: "Unordered List",
  check: "Check List",
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  h4: "Heading 4",
  h5: "Heading 5",
  h6: "Heading 6",
  number: "Ordered List",
  paragraph: "Normal Text",
  quote: "Blockquote",
};

export const FORMAT_LABELS: Readonly<Record<TextFormat, string>> = {
  bold: "Bold",
  code: "Inline code",
  italic: "Italic",
  strikethrough: "Strikethrough",
  subscript: "Subscript",
  superscript: "Superscript",
  underline: "Underline",
};

const PRESSED_ATTR = "aria-pressed";
const CHECKED_ATTR = "aria-checked";
const EXPANDED_ATTR = "aria-expanded";
const INVALID_ATTR = "aria-invalid";
const BELOW_ATTR = "data-below";
const CARET_LEFT_PROPERTY = "--ve-caret-left";
const APPLY_KEY = "Enter";
const CLOSE_KEY = "Escape";
const NEXT_KEY = "ArrowDown";
const PREVIOUS_KEY = "ArrowUp";
const FIRST_KEY = "Home";
const LAST_KEY = "End";
const TAB_KEY = "Tab";
const CONTROLS = "button, input";
const GAP_PX = 10;
const VIEWPORT_MARGIN_PX = 8;
const CARET_MARGIN_PX = 12;
const MENU_GAP_PX = 5;
const LINK_PROBLEM_ID = "ve-link-problem";
const LINK_PROBLEM =
  "Use an address that starts with http:, https:, mailto: or tel:, or a relative one.";
const ADDRESS_OF_A_DOCUMENT = "Link to a document";
const OUT_OF_VIEW = "hidden";
const IN_CAPTURE_PHASE = true;
const KEYBOARD_CLICK = 0;

const iconOf = (name: IconName): string => ICONS[name];

const formatButtonOf = (format: TextFormat): string =>
  `<button type="button" class="button" ${ACTION_ATTR}="${format}" ${PRESSED_ATTR}="false" aria-label="${FORMAT_LABELS[format]}" title="${FORMAT_LABELS[format]}">${iconOf(format)}</button>`;

const blockItemOf = (type: BlockType): string =>
  `<button type="button" role="menuitemradio" class="dropdown-item" ${BLOCK_TYPE_ATTR}="${type}" ${CHECKED_ATTR}="false" tabindex="-1">${iconOf(type)}<span class="text">${BLOCK_LABELS[type]}</span></button>`;

const blockGroupOf = (types: readonly BlockType[]): string =>
  types.length === 0
    ? ""
    : `<div class="group" data-group="text">
  <button type="button" class="dropdown" ${ACTION_ATTR}="${BLOCK_TYPE_ACTION}" aria-haspopup="menu" ${EXPANDED_ATTR}="false" aria-label="Block type" title="Turn the whole block into another type">
    <span class="dropdown-icon">${iconOf(PARAGRAPH)}</span><span class="dropdown-label">${BLOCK_LABELS.paragraph}</span><i class="dropdown-caret"></i>
  </button>
  <div class="dropdown-items" role="menu" aria-label="Turn the whole block into" hidden>${types.map(blockItemOf).join("")}</div>
</div>`;

const formatGroupOf = (formats: readonly TextFormat[]): string =>
  formats.length === 0
    ? ""
    : `<div class="group" data-group="format">${formats.map(formatButtonOf).join("")}</div>`;

const linkGroupOf = (hasLinks: boolean): string =>
  hasLinks
    ? `<div class="group" data-group="features"><button type="button" class="button" ${ACTION_ATTR}="${LINK_ACTION}" ${PRESSED_ATTR}="false" aria-label="Link" title="Link">${iconOf("link")}</button></div>`
    : "";

const LINK_EDITOR = `<div class="link-editor" hidden>
  <div class="link-preview">
    <span class="new-tab" title="Opens in a new tab" hidden>${iconOf("newTab")}</span>
    <a class="address" target="_blank" rel="noopener noreferrer"></a>
    <button type="button" class="button" ${ACTION_ATTR}="${EDIT_LINK_ACTION}" aria-label="Edit link" title="Edit link">${iconOf("edit")}</button>
    <button type="button" class="button" ${ACTION_ATTR}="${REMOVE_LINK_ACTION}" aria-label="Remove link" title="Remove link">${iconOf("remove")}</button>
  </div>
  <form class="link-form" novalidate hidden>
    <input type="text" inputmode="url" aria-label="Link address" aria-describedby="${LINK_PROBLEM_ID}" placeholder="https://">
    <label class="choice"><input type="checkbox"> Open in new tab</label>
    <button type="submit" class="save" ${ACTION_ATTR}="${SAVE_LINK_ACTION}">Save</button>
    <p role="alert" id="${LINK_PROBLEM_ID}" hidden></p>
  </form>
</div>`;

const templateOf = (formats: VeRichTextFormats): string => {
  const groups = [
    blockGroupOf(blockTypesOf(formats)),
    formatGroupOf(textFormatsOf(formats)),
    linkGroupOf(formats.hasLinks),
  ].filter((group) => group !== "");
  return `<style>${TOOLBAR_STYLE}</style>
<div class="inline-toolbar" role="toolbar" aria-label="Text formatting" hidden>
  <div class="caret"></div>
  ${groups.join('<div class="divider"></div>')}
</div>
${formats.hasLinks ? LINK_EDITOR : ""}`;
};

const within = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(value, max));

type Position = { left: number; top: number };

type Placed = Position & { isBelow: boolean };

const covers = ({ left, top }: Position, { height, width }: DOMRect, toggle: DOMRect): boolean =>
  left < toggle.right &&
  left + width > toggle.left &&
  top < toggle.bottom &&
  top + height > toggle.top;

const toggleRectIn = (doc: Document): DOMRect | null =>
  doc.querySelector(`[${DATA_VE_TOGGLE_ATTR}]`)?.getBoundingClientRect() ?? null;

const leftWithin = (left: number, size: DOMRect, win: Window): number =>
  within(left, VIEWPORT_MARGIN_PX, win.innerWidth - size.width - VIEWPORT_MARGIN_PX);

const topWithin = (top: number, size: DOMRect, win: Window): number =>
  within(top, VIEWPORT_MARGIN_PX, win.innerHeight - size.height - VIEWPORT_MARGIN_PX);

const sideOfField = (size: DOMRect, field: DOMRect | null, win: Window): Side | null => {
  if (!field || (field.width === 0 && field.height === 0)) return null;
  const above = field.top - size.height - GAP_PX;
  if (above >= VIEWPORT_MARGIN_PX) return { isBelow: false, top: above };
  const below = field.bottom + GAP_PX;
  if (below + size.height <= win.innerHeight - VIEWPORT_MARGIN_PX)
    return { isBelow: true, top: below };
  return null;
};

type Side = { isBelow: boolean; top: number };

const placeOver = (
  size: DOMRect,
  target: DOMRect,
  win: Window,
  field: DOMRect | null = null
): Placed => {
  const topAbove = target.top - size.height - GAP_PX;
  const side = sideOfField(size, field, win);
  const isBelow =
    side?.isBelow ??
    (topAbove < VIEWPORT_MARGIN_PX &&
      target.bottom + GAP_PX + size.height <= win.innerHeight - VIEWPORT_MARGIN_PX);
  const placed = {
    left: leftWithin(target.left + target.width / 2 - size.width / 2, size, win),
    top: topWithin(side?.top ?? (isBelow ? target.bottom + GAP_PX : topAbove), size, win),
  };
  const toggle = toggleRectIn(win.document);
  if (!toggle || !covers(placed, size, toggle)) return { ...placed, isBelow };
  const beside = { ...placed, left: leftWithin(toggle.left - size.width - GAP_PX, size, win) };
  if (!covers(beside, size, toggle)) return { ...beside, isBelow };
  const edge = isBelow ? target.bottom : target.top;
  return { ...placed, isBelow, top: topWithin(Math.max(edge, toggle.bottom) + GAP_PX, size, win) };
};

const placeUnder = (
  size: DOMRect,
  target: DOMRect,
  toolbar: (Placed & { height: number }) | null,
  win: Window
): Position => {
  const below = toolbar?.isBelow ? toolbar.top + toolbar.height + GAP_PX : target.bottom + GAP_PX;
  const above = (toolbar && !toolbar.isBelow ? toolbar.top : target.top) - GAP_PX - size.height;
  const fitsBelow = below + size.height <= win.innerHeight - VIEWPORT_MARGIN_PX;
  return {
    left: leftWithin(target.left, size, win),
    top: topWithin(fitsBelow || above < VIEWPORT_MARGIN_PX ? below : above, size, win),
  };
};

const isInView = (target: DOMRect, win: Window): boolean =>
  target.bottom > 0 && target.top < win.innerHeight;

const keepSelectionOfThePage = (event: Event): void => {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
};

const actionOf = (event: Event): string | null => {
  const button = event.target instanceof Element ? event.target.closest("button") : null;
  return button?.getAttribute(ACTION_ATTR) ?? null;
};

export function createToolbar(
  doc: Document,
  formats: VeRichTextFormats,
  anchors: ToolbarAnchors,
  events: ToolbarEvents
): Toolbar {
  const win = doc.defaultView ?? window;
  const host = doc.createElement("div");
  host.setAttribute(DATA_VE_RICH_TEXT_TOOLBAR_ATTR, "");
  host.setAttribute(DATA_VE_LAYER_ATTR, "toolbar");
  const shadow = host.attachShadow({ mode: "open" });
  // security-allow raw-html: built only from the plugin's constant icons and labels, picked by known format names
  shadow.innerHTML = templateOf(formats);
  doc.body.append(host);

  const textFormats = textFormatsOf(formats);
  const hasControls =
    blockTypesOf(formats).length > 0 || textFormats.length > 0 || formats.hasLinks;
  const inline = shadow.querySelector<HTMLElement>(".inline-toolbar") as HTMLElement;
  const dropdown = shadow.querySelector<HTMLButtonElement>(".dropdown");
  const menu = shadow.querySelector<HTMLElement>(".dropdown-items");
  const linkEditor = shadow.querySelector<HTMLElement>(".link-editor");
  const linkPreview = shadow.querySelector<HTMLElement>(".link-preview");
  const linkAddress = shadow.querySelector<HTMLAnchorElement>(".address");
  const newTabSign = shadow.querySelector<HTMLElement>(".new-tab");
  const linkForm = shadow.querySelector<HTMLFormElement>(".link-form");
  const linkInput = shadow.querySelector<HTMLInputElement>('input[type="text"]');
  const newTabChoice = shadow.querySelector<HTMLInputElement>('input[type="checkbox"]');
  const linkProblem = shadow.querySelector<HTMLElement>(`#${LINK_PROBLEM_ID}`);

  let shown: EditorSelection | null = null;
  let isHeld = false;
  let isDropdownPointed = false;
  let areBlocksShown = false;

  const isMenuOpen = () => menu !== null && !menu.hidden;
  const isEditingLink = () => linkForm !== null && !linkForm.hidden;
  const hasFocus = () => shadow.activeElement !== null;

  const showBlocks = () => {
    const isShown = isMenuOpen() || isDropdownPointed;
    if (isShown === areBlocksShown) return;
    areBlocksShown = isShown;
    events.onBlocksShown(isShown);
  };

  const moveTo = (panel: HTMLElement, { left, top }: Position) => {
    const zoom = zoomOf(host);
    panel.style.transform = `translate(${left / zoom}px, ${top / zoom}px)`;
  };

  const placeMenu = () => {
    if (!menu || !dropdown || menu.hidden) return;
    menu.style.maxHeight = "";
    const button = dropdown.getBoundingClientRect();
    const height = menu.getBoundingClientRect().height;
    const room = MENU_GAP_PX + VIEWPORT_MARGIN_PX;
    const below = win.innerHeight - button.bottom - room;
    const above = button.top - room;
    const isBelow = height <= below || (height > above && below >= above);
    menu.toggleAttribute(BELOW_ATTR, isBelow);
    const space = isBelow ? below : above;
    if (height > space) menu.style.maxHeight = `${Math.max(space, 0) / zoomOf(host)}px`;
  };

  const placeInline = (target: DOMRect | null): (Placed & { height: number }) | null => {
    if (inline.hidden || !target) return null;
    const size = inline.getBoundingClientRect();
    const placed = placeOver(size, target, win, anchors.field?.() ?? null);
    moveTo(inline, placed);
    inline.toggleAttribute(BELOW_ATTR, placed.isBelow);
    const zoom = zoomOf(host);
    const caretLeft = within(
      target.left + target.width / 2 - placed.left,
      CARET_MARGIN_PX,
      size.width - CARET_MARGIN_PX
    );
    inline.style.setProperty(CARET_LEFT_PROPERTY, `${caretLeft / zoom}px`);
    inline.style.visibility = isInView(target, win) ? "" : OUT_OF_VIEW;
    placeMenu();
    return { ...placed, height: size.height };
  };

  const placeLinkEditor = (
    target: DOMRect | null,
    toolbar: (Placed & { height: number }) | null
  ) => {
    if (!linkEditor || linkEditor.hidden || !target) return;
    const size = linkEditor.getBoundingClientRect();
    moveTo(linkEditor, placeUnder(size, target, toolbar, win));
    linkEditor.style.visibility = isInView(target, win) || isEditingLink() ? "" : OUT_OF_VIEW;
  };

  const place = () => {
    const selection = anchors.selection();
    const toolbar = placeInline(selection);
    placeLinkEditor(anchors.link() ?? selection, toolbar);
  };

  const press = (action: string, isPressed: boolean) => {
    shadow
      .querySelector(`[${ACTION_ATTR}="${action}"]`)
      ?.setAttribute(PRESSED_ATTR, String(isPressed));
  };

  const showBlockType = (type: BlockType | null) => {
    if (!dropdown || !menu) return;
    const icon = dropdown.querySelector(".dropdown-icon");
    const label = dropdown.querySelector(".dropdown-label");
    // security-allow raw-html: one of the plugin's constant SVG icons
    if (icon) icon.innerHTML = iconOf(type ?? PARAGRAPH);
    if (label) {
      label.textContent = type === null ? "" : BLOCK_LABELS[type];
      label.toggleAttribute("hidden", type === null);
    }
    for (const item of menu.querySelectorAll(`[${BLOCK_TYPE_ATTR}]`)) {
      item.setAttribute(CHECKED_ATTR, String(item.getAttribute(BLOCK_TYPE_ATTR) === type));
    }
  };

  const menuItems = (): HTMLElement[] =>
    menu ? [...menu.querySelectorAll<HTMLElement>(`[${BLOCK_TYPE_ATTR}]`)] : [];

  const focusItem = (item: HTMLElement | undefined) => {
    for (const other of menuItems()) other.tabIndex = other === item ? 0 : -1;
    item?.focus();
  };

  const openMenu = (isFromKeyboard: boolean) => {
    if (!menu || !dropdown) return;
    menu.hidden = false;
    dropdown.setAttribute(EXPANDED_ATTR, "true");
    placeMenu();
    showBlocks();
    if (isFromKeyboard) {
      const checked = menuItems().find((item) => item.getAttribute(CHECKED_ATTR) === "true");
      focusItem(checked ?? menuItems()[0]);
    }
  };

  const closeMenu = () => {
    if (!menu || !dropdown || menu.hidden) return;
    const wasFocused = menu.contains(shadow.activeElement);
    menu.hidden = true;
    dropdown.setAttribute(EXPANDED_ATTR, "false");
    showBlocks();
    if (wasFocused) dropdown.focus();
  };

  const sayLinkProblem = (problem: string | null) => {
    if (linkInput && problem) linkInput.setAttribute(INVALID_ATTR, "true");
    else linkInput?.removeAttribute(INVALID_ATTR);
    if (linkProblem) {
      linkProblem.textContent = problem ?? "";
      linkProblem.hidden = problem === null;
    }
    place();
  };

  const showLinkPreview = (link: ShownLink | null) => {
    if (!linkEditor || !linkPreview || !linkAddress || isEditingLink()) return;
    linkEditor.hidden = link === null;
    linkPreview.hidden = link === null;
    if (!link) return;
    linkAddress.textContent = link.url === "" ? ADDRESS_OF_A_DOCUMENT : link.url;
    if (isAllowedLinkUrl(link.url)) linkAddress.setAttribute("href", link.url);
    else linkAddress.removeAttribute("href");
    if (newTabSign) newTabSign.hidden = !link.newTab;
  };

  const dismissLink = (): boolean => {
    if (!linkForm || linkForm.hidden) return false;
    linkForm.hidden = true;
    sayLinkProblem(null);
    if (linkEditor) linkEditor.hidden = true;
    return true;
  };

  const closeLink = () => {
    if (dismissLink()) events.onPopoverClosed();
  };

  const editLink = () => {
    if (!linkEditor || !linkForm || !linkInput || !shown) return;
    const link = shown.formats.link;
    closeMenu();
    linkEditor.hidden = false;
    if (linkPreview) linkPreview.hidden = true;
    linkForm.hidden = false;
    linkInput.value = link?.url ?? "";
    if (newTabChoice) newTabChoice.checked = link?.newTab ?? false;
    place();
    linkInput.focus();
    linkInput.select();
  };

  const applyLink = () => {
    if (!linkInput) return;
    const url = linkUrlOf(linkInput.value);
    if (url !== "" && !isAllowedLinkUrl(url)) {
      sayLinkProblem(LINK_PROBLEM);
      return;
    }
    events.onLink(url === "" ? null : { newTab: newTabChoice?.checked === true, url });
    closeLink();
  };

  const chooseBlockType = (item: Element) => {
    const type = item.getAttribute(BLOCK_TYPE_ATTR) as BlockType;
    const wasFocused = hasFocus();
    closeMenu();
    events.onBlockType(type);
    if (wasFocused) events.onPopoverClosed();
  };

  const runAction = (event: MouseEvent) => {
    const item =
      event.target instanceof Element ? event.target.closest(`[${BLOCK_TYPE_ATTR}]`) : null;
    if (item) {
      chooseBlockType(item);
      return;
    }
    const action = actionOf(event);
    if (action === BLOCK_TYPE_ACTION && isMenuOpen()) closeMenu();
    else if (action === BLOCK_TYPE_ACTION) openMenu(event.detail === KEYBOARD_CLICK);
    else if (action === LINK_ACTION && shown?.formats.link) events.onLink(null);
    else if (action === LINK_ACTION || action === EDIT_LINK_ACTION) editLink();
    else if (action === REMOVE_LINK_ACTION) events.onLink(null);
    else if (action === SAVE_LINK_ACTION) applyLink();
    else if (action && (textFormats as readonly string[]).includes(action)) {
      events.onFormat(action as TextFormat);
    }
  };

  const controls = (): HTMLElement[] =>
    [...shadow.querySelectorAll<HTMLElement>(CONTROLS)].filter(
      (control) =>
        control.closest("[hidden]") === null &&
        !menu?.contains(control) &&
        !(control instanceof HTMLButtonElement && control.disabled)
    );

  const focusControls = (): boolean => {
    const [first] = controls();
    first?.focus();
    return first !== undefined;
  };

  const moveAmongControls = (event: KeyboardEvent) => {
    const reachable = controls();
    const at = reachable.indexOf(shadow.activeElement as HTMLElement);
    const last = reachable.length - 1;
    const previous = at <= 0 ? last : at - 1;
    const next = at >= last ? 0 : at + 1;
    event.preventDefault();
    reachable[event.shiftKey ? previous : next]?.focus();
  };

  const moveInMenu = (event: KeyboardEvent) => {
    const items = menuItems();
    const at = items.indexOf(shadow.activeElement as HTMLElement);
    const last = items.length - 1;
    if (event.key === NEXT_KEY) focusItem(items[at >= last ? 0 : at + 1]);
    else if (event.key === PREVIOUS_KEY) focusItem(items[at <= 0 ? last : at - 1]);
    else if (event.key === FIRST_KEY) focusItem(items[0]);
    else if (event.key === LAST_KEY) focusItem(items[last]);
    else if (event.key === TAB_KEY) closeMenu();
    else return;
    event.preventDefault();
  };

  const handleKey = (event: KeyboardEvent) => {
    if (event.key === CLOSE_KEY) {
      event.preventDefault();
      event.stopPropagation();
      if (isMenuOpen()) closeMenu();
      else if (isEditingLink()) closeLink();
      else events.onPopoverClosed();
      return;
    }
    if (isMenuOpen() && menu?.contains(shadow.activeElement)) {
      moveInMenu(event);
      return;
    }
    if (event.key === TAB_KEY) {
      moveAmongControls(event);
      return;
    }
    if (event.key === APPLY_KEY && event.target === linkInput) {
      event.preventDefault();
      event.stopPropagation();
      applyLink();
    }
  };

  const closeMenuOnPressElsewhere = (event: Event) => {
    if (!isMenuOpen()) return;
    const path = event.composedPath();
    if (!path.includes(menu as HTMLElement) && !path.includes(dropdown as HTMLElement)) {
      closeMenu();
    }
  };

  const pointDropdown = (isPointed: boolean) => () => {
    isDropdownPointed = isPointed;
    showBlocks();
  };

  shadow.addEventListener("click", runAction as EventListener);
  shadow.addEventListener("mousedown", keepSelectionOfThePage);
  shadow.addEventListener("keydown", handleKey as EventListener);
  linkForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    applyLink();
  });
  linkInput?.addEventListener("input", () => sayLinkProblem(null));
  dropdown?.addEventListener("pointerenter", pointDropdown(true));
  dropdown?.addEventListener("pointerleave", pointDropdown(false));
  doc.addEventListener("pointerdown", closeMenuOnPressElsewhere, IN_CAPTURE_PHASE);

  const show = (selection: EditorSelection) => {
    shown = selection;
    if (!hasControls) return;
    const isShown = selection.hasRange && !isHeld;
    inline.hidden = !isShown;
    if (!isShown) closeMenu();
    for (const format of textFormats) press(format, selection.formats.textFormats[format]);
    press(LINK_ACTION, selection.formats.link !== null);
    const linkButton = shadow.querySelector<HTMLButtonElement>(`[${ACTION_ATTR}="${LINK_ACTION}"]`);
    if (linkButton) {
      const isDisabled = !selection.hasText && selection.formats.link === null;
      if (isDisabled && shadow.activeElement === linkButton) {
        controls()
          .find((control) => control !== linkButton)
          ?.focus();
      }
      linkButton.disabled = isDisabled;
    }
    showBlockType(selection.formats.block);
    if (formats.hasLinks) showLinkPreview(selection.formats.link);
    place();
  };

  return {
    closePopover() {
      if (isMenuOpen()) {
        closeMenu();
        return true;
      }
      if (isEditingLink()) {
        closeLink();
        return true;
      }
      return false;
    },
    editLink,
    focus: focusControls,
    follow: place,
    holdWhileSelecting() {
      isHeld = true;
      inline.hidden = true;
      closeMenu();
      if (dismissLink() && shown) showLinkPreview(shown.formats.link);
    },
    host,
    isEditingLink,
    release() {
      if (!isHeld) return;
      isHeld = false;
      if (shown) show(shown);
    },
    remove() {
      doc.removeEventListener("pointerdown", closeMenuOnPressElsewhere, IN_CAPTURE_PHASE);
      host.remove();
    },
    show,
  };
}
