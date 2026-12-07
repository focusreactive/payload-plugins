import {
  ACCENT_ADMIN_VAR,
  ACCENT_GLOBAL_VAR,
  ACCENT_TEXT_VAR,
  ACCENT_VAR,
} from "./overlay/constants.js";

export type AccentOptions = {
  /**
   * Colour of the frames, the Edit badge and the toggle's "on" dot. Pick one that stands apart
   * from the site's own palette. Defaults to violet.
   */
  accentColor?: string;
  /** Text colour on the Edit badge. Defaults to white; use a dark one with a light accent. */
  accentTextColor?: string;
  /** Colour of targets that open in the admin. Default amber. */
  adminAccentColor?: string;
  /** Colour of targets that open in the admin and belong to a document other than the page's own, a global included. Default teal. */
  globalAccentColor?: string;
};

/**
 * Sets the accent the overlay and the toggle draw with as custom properties on the page root,
 * and returns how to take them away. Without options the overlay keeps its default violet.
 */
export function applyAccent(
  doc: Document,
  { accentColor, accentTextColor, adminAccentColor, globalAccentColor }: AccentOptions
): () => void {
  const root = doc.documentElement;
  const set = [
    [ACCENT_VAR, accentColor],
    [ACCENT_TEXT_VAR, accentTextColor],
    [ACCENT_ADMIN_VAR, adminAccentColor],
    [ACCENT_GLOBAL_VAR, globalAccentColor],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  for (const [name, value] of set) root.style.setProperty(name, value);
  return () => {
    for (const [name] of set) root.style.removeProperty(name);
  };
}
