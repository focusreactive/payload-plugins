import { kitOptions } from "../options";
import type { ActionProps } from "../payload-compat";
import { viewerRoles } from "../roles";
import { CreateLauncher } from "../create/CreateLauncher";
import { createItems } from "../create/items";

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
