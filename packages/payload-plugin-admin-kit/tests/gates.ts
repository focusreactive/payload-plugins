import { panelUser } from "@focus-reactive/payload-plugin-guard";

export const ACCESS = {
  search: panelUser,
  customizeDashboard: panelUser,
  personalizeSidebar: panelUser,
};

export const accessFor = (views: Record<string, unknown> = {}) => ({
  ...ACCESS,
  ...Object.fromEntries(Object.keys(views).map((key) => [`openView:${key}`, panelUser])),
});
