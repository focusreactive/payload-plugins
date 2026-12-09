import {
  LINK_SUGGESTIONS_WINDOW_MS,
  MAX_LINK_SUGGESTION_REQUESTS_PER_WINDOW,
} from "../../constants";
import { createUserThrottle } from "../throttle";

export const takeLinkSuggestionsSlot = createUserThrottle(
  LINK_SUGGESTIONS_WINDOW_MS,
  MAX_LINK_SUGGESTION_REQUESTS_PER_WINDOW
);
