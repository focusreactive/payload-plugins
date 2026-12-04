import type { I18nClient } from "@payloadcms/translations";
import type { Payload, SanitizedPermissions, TypedUser } from "payload";

import { kitOptions } from "../options.js";
import { viewerRoles } from "../roles.js";
import { CreateLauncher } from "./CreateLauncher.js";
import { createItems } from "./items.js";

type ActionProps = {
  i18n: I18nClient;
  payload: Payload;
  permissions?: SanitizedPermissions;
  user?: TypedUser | null;
};

export const CreateAction = ({ i18n, payload, permissions, user }: ActionProps) => {
  const options = kitOptions(payload.config);
  const collections = createItems({
    config: payload.config,
    permissions,
    roles: viewerRoles(options, user),
    i18n,
    entries: options.create?.collections ?? [],
  });
  return collections.length > 0 ? (
    <CreateLauncher collections={collections} variant="menu" />
  ) : null;
};
