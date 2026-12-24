import type { Payload } from "payload";

import type { ReplacedGraphic } from "./branding/config";
import { parseTokens, tokenWarnings } from "./branding/tokens";
import { dashboardWarnings } from "./dashboard/config";
import { checkSidebarPlacement, unplacedMessage } from "./drift";
import { savedViewWarnings } from "./saved-view";
import { settingsWarnings } from "./settings/entries";
import { sidebarWarnings } from "./sidebar/config";
import { createWarnings, searchWarnings } from "./topbar/config";
import type { AdminKitOptions } from "./types";

const viewWarnings = (options: AdminKitOptions): string[] =>
  options.sidebar
    ? []
    : Object.keys(options.views ?? {}).map(
        (key) =>
          `admin-kit: views need sidebar to get a nav link: place { view: "${key}" } in sidebar.sections.`
      );

const navWarning = (replacedNav: string | undefined): string[] =>
  replacedNav
    ? [
        `admin-kit: replaced the project's admin.components.Nav (${replacedNav}) because sidebar is set. Remove sidebar to keep that Nav, or move its links into sidebar.sections.`,
      ]
    : [];

const graphicWarnings = (replaced: ReplacedGraphic[]): string[] =>
  replaced.map(
    ({ name, option, path }) =>
      `admin-kit: replaced the project's admin.components.graphics.${name} (${path}) because branding.${option} is set. Remove branding.${option} to keep that ${name}.`
  );

type Replaced = { nav?: string; graphics?: ReplacedGraphic[] };

export const devWarnings = async (
  payload: Payload,
  options: AdminKitOptions,
  replaced: Replaced = {}
): Promise<string[]> => {
  const { unplaced } = checkSidebarPlacement(payload.config);
  return [
    ...navWarning(replaced.nav),
    ...graphicWarnings(replaced.graphics ?? []),
    ...(unplaced.length > 0 ? [unplacedMessage(unplaced)] : []),
    ...sidebarWarnings(payload.config, options),
    ...viewWarnings(options),
    ...(options.branding?.tokens ? tokenWarnings(parseTokens(options.branding.tokens)) : []),
    ...dashboardWarnings(payload.config, options),
    ...searchWarnings(payload.config, options),
    ...createWarnings(payload.config, options),
    ...settingsWarnings(payload.config, options),
    ...(await savedViewWarnings(payload, options)),
  ];
};
