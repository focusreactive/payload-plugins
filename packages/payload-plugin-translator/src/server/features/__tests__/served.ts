import type { Endpoint } from "payload";

import { DEFAULT_BASE_PATH } from "../../../settings";
import type { TranslatorGate } from "../../../types/TranslatorAccess.types";
import { guardedRoute } from "../../modules/plugin-config/guardedRoute";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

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
