import { GENERATE_WINDOW_MS, MAX_GENERATIONS_PER_WINDOW } from "../../constants/generation";
import { createUserThrottle } from "../throttle";

export const takeGenerationSlot = createUserThrottle(
  GENERATE_WINDOW_MS,
  MAX_GENERATIONS_PER_WINDOW
);
