import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { getVisibleEntities } from "@payloadcms/ui/shared";
import { getAccessResults } from "payload";

import { openViewsOf } from "../capabilities";
import { viewerRoles } from "../roles";
import type { AdminKitOptions } from "../types";
import { changePersonal, type PersonalIntent } from "./personal";
import { visibleSidebar } from "./resolve";

const TEXT_MAX = 200;

const isText = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && value.length <= TEXT_MAX;

export const parsePersonalIntent = (body: unknown): PersonalIntent => {
  const { intent, pin, collection, id } = (body ?? {}) as Record<string, unknown>;
  if ((intent === "pin" || intent === "unpin") && isText(pin)) {
    return { intent, pin };
  }
  if (intent === "opened" && isText(collection) && isText(id)) {
    return { intent, collection, id };
  }
  throw new GuardError(400, "Expected a pin, unpin or opened intent");
};

export const personalizeSidebar =
  (options: AdminKitOptions) =>
  async ({ req, principal, input }: PanelHandlerArgs<PersonalIntent>) => {
    const sections = visibleSidebar({
      options,
      permissions: await getAccessResults({ req }),
      visibleEntities: getVisibleEntities({ req }),
      roles: viewerRoles(options, principal.user),
      openViews: await openViewsOf(req, options),
    });
    return changePersonal(req, { options, sections }, input);
  };
