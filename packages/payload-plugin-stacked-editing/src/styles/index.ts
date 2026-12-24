import { BREADCRUMBS_CSS } from "./breadcrumbs";
import { CARD_CSS } from "./card";
import { DRAWER_CSS } from "./drawer";
import { FLASH_CSS } from "./flash";
import { PANEL_CSS } from "./panel";
import { ROW_HEADER_CSS } from "./rows";

export const STACKED_EDITING_CSS = [
  PANEL_CSS,
  BREADCRUMBS_CSS,
  ROW_HEADER_CSS,
  DRAWER_CSS,
  FLASH_CSS,
  CARD_CSS,
].join("\n");
