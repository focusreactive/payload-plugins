import type { Payload } from "payload";

import type { ReplacedGraphic } from "./branding/config.js";
import { parseTokens, tokenWarnings } from "./branding/tokens.js";
import { dashboardWarnings } from "./dashboard/config.js";
import { PRESETS, presetWhere } from "./data.js";
import { checkSidebarPlacement, unplacedMessage } from "./drift.js";
import { settingsWarnings } from "./settings/entries.js";
import { createWarnings, searchWarnings } from "./topbar/config.js";
import type { AdminKitOptions, QueueOptions } from "./types.js";

type PresetUser = { kind: "queue" | "list chip"; name: string; option: string };

const presetWarning = async (
  payload: Payload,
  { kind, name, option }: PresetUser,
  { collection, preset }: Pick<QueueOptions, "collection" | "preset">
): Promise<string | undefined> => {
  const { totalDocs } = await payload.count({
    collection: PRESETS,
    overrideAccess: true,
    where: presetWhere({ collection, preset }),
  });
  if (totalDocs === 0) {
    return `admin-kit: ${kind} "${name}" names the preset "${preset}" on "${collection}", but no shared preset has that title, so the ${kind === "queue" ? "queue" : "chip"} is hidden. Create the preset in the list and share it with everyone, or fix the title in ${option}.`;
  }
  if (totalDocs > 1) {
    return `admin-kit: ${totalDocs} shared presets on "${collection}" are titled "${preset}"; ${kind} "${name}" uses the oldest. Rename the others.`;
  }
  return undefined;
};

const lookUp = async (
  payload: Payload,
  user: PresetUser,
  queue: Pick<QueueOptions, "collection" | "preset">
): Promise<string | undefined> => {
  try {
    return await presetWarning(payload, user, queue);
  } catch (error) {
    return `admin-kit: could not look up the preset of ${user.kind} "${user.name}": ${error instanceof Error ? error.message : String(error)}`;
  }
};

const queueWarnings = async (payload: Payload, options: AdminKitOptions): Promise<string[]> => {
  const queues = Object.entries(options.queues ?? {});
  const withoutPresets = new Set(
    queues
      .filter(
        ([, queue]) => payload.collections[queue.collection]?.config.enableQueryPresets !== true
      )
      .map(([, queue]) => queue.collection)
  );
  const missing =
    withoutPresets.size > 0
      ? [
          `admin-kit: queues need query presets. Set enableQueryPresets: true on ${[...withoutPresets].map((slug) => `"${slug}"`).join(", ")}.`,
        ]
      : [];
  if (!payload.collections[PRESETS]) {
    return missing;
  }
  const found = await Promise.all(
    queues
      .filter(([, queue]) => !withoutPresets.has(queue.collection))
      .map(([key, queue]) => lookUp(payload, { kind: "queue", name: key, option: "queues" }, queue))
  );
  return [...missing, ...found.filter((warning) => warning !== undefined)];
};

const chipWarnings = async (payload: Payload, options: AdminKitOptions): Promise<string[]> => {
  if (!payload.collections[PRESETS]) {
    return [];
  }
  const found = await Promise.all(
    Object.entries(options.lists ?? {}).flatMap(([collection, list]) =>
      (list.chips?.presets ?? []).map((preset) =>
        lookUp(
          payload,
          { kind: "list chip", name: preset, option: `lists.${collection}.chips.presets` },
          { collection, preset }
        )
      )
    )
  );
  return found.filter((warning) => warning !== undefined);
};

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
    ...viewWarnings(options),
    ...(options.branding?.tokens ? tokenWarnings(parseTokens(options.branding.tokens)) : []),
    ...dashboardWarnings(payload.config, options),
    ...searchWarnings(payload.config, options),
    ...createWarnings(payload.config, options),
    ...settingsWarnings(payload.config, options),
    ...(await queueWarnings(payload, options)),
    ...(await chipWarnings(payload, options)),
  ];
};
