import type { Endpoint } from "payload";

import { DEFAULT_BASE_PATH } from "../../../settings.js";
import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";
import { guardedRoute } from "../../modules/plugin-config/guardedRoute.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

export const granted = async (): Promise<boolean> => {
  return true;
};

export const checksGranted = {
  mayPublish: granted,
  mayTranslateInBulk: granted,
  mayManageJobs: granted,
};

export const served = (
  routes: readonly ModuleRoute[],
  gate: TranslatorGate = () => true
): Endpoint[] => {
  return routes.map((route) => guardedRoute(route, gate, `${DEFAULT_BASE_PATH}${route.path}`));
};
