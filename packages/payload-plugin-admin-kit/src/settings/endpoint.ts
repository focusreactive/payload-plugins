import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { getAccessResults } from "payload";

import {
  changePersonalLayout,
  type LayoutIntent,
  type LayoutViewer,
  personalLayout,
} from "./personal-layout";

export const parseIntent = (body: unknown): LayoutIntent => {
  const { intent, widget } = (body ?? {}) as Record<string, unknown>;
  if (intent === "reset") {
    return { intent };
  }
  if ((intent === "show" || intent === "hide") && typeof widget === "string") {
    return { intent, widget };
  }
  throw new GuardError(400, "Expected a show, hide or reset intent");
};

const viewerOf = async (
  { req, principal }: Pick<PanelHandlerArgs<unknown>, "req" | "principal">,
  options: LayoutViewer["options"]
): Promise<LayoutViewer> => ({
  req,
  user: principal.user,
  permissions: await getAccessResults({ req }),
  options,
});

export const readSettings =
  (options: LayoutViewer["options"]) => async (args: PanelHandlerArgs<unknown>) =>
    personalLayout(await viewerOf(args, options));

export const writeSettings =
  (options: LayoutViewer["options"]) => async (args: PanelHandlerArgs<LayoutIntent>) =>
    changePersonalLayout(await viewerOf(args, options), args.input);
