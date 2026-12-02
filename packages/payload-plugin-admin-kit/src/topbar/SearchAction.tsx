import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { Payload, SanitizedPermissions, TypedUser, VisibleEntities } from "payload";
import { formatAdminURL } from "payload/shared";

import { SEARCH_PATH } from "../constants.js";
import { kitOptions } from "../options.js";
import { viewerRoles } from "../roles.js";
import { resolveSidebar } from "../sidebar/resolve.js";
import type { AdminKitOptions } from "../types.js";
import { createItems } from "./items.js";
import { type GoToItem, SearchDialog } from "./SearchDialog.js";

type ActionProps = {
  i18n: I18nClient;
  payload: Payload;
  permissions?: SanitizedPermissions;
  user?: TypedUser | null;
  visibleEntities?: VisibleEntities;
};

const goToItems = (
  props: Required<Pick<ActionProps, "permissions" | "visibleEntities">> & ActionProps,
  options: AdminKitOptions,
  roles: string[]
): GoToItem[] => {
  const { i18n, payload, permissions, visibleEntities } = props;
  const { config } = payload;
  const home = {
    href: formatAdminURL({ adminRoute: config.routes.admin, path: "" }),
    label: i18n.t("general:dashboard"),
  };
  if (options.sidebar) {
    const sidebar = resolveSidebar({
      options,
      config,
      permissions,
      visibleEntities,
      roles,
      i18n,
      counts: {},
      presets: {},
      renderIcon: () => null,
    });
    const entries = sidebar.sections.flatMap((section) =>
      section.groups.flatMap((group) => group.entries)
    );
    return [home, ...entries.map(({ href, label }) => ({ href, label }))];
  }
  const collections = config.collections
    .filter(
      ({ slug }) =>
        visibleEntities.collections.includes(slug) && permissions.collections?.[slug]?.read
    )
    .map(({ slug, labels }) => ({
      href: formatAdminURL({ adminRoute: config.routes.admin, path: `/collections/${slug}` }),
      label: getTranslation(labels.plural, i18n) as string,
    }));
  return [home, ...collections];
};

export const SearchAction = (props: ActionProps) => {
  const { i18n, payload, permissions, user, visibleEntities } = props;
  if (!(permissions && visibleEntities)) {
    return null;
  }
  const options = kitOptions(payload.config);
  const roles = viewerRoles(options, user);
  const create = createItems({
    config: payload.config,
    permissions,
    roles,
    i18n,
    entries: options.create?.collections ?? [],
  });
  const adminRoute = payload.config.routes.admin;

  return (
    <SearchDialog
      create={create.map((item) => ({
        href: formatAdminURL({ adminRoute, path: `/collections/${item.slug}/create` }),
        label: item.label,
      }))}
      endpoint={formatAdminURL({ apiRoute: payload.config.routes.api, path: SEARCH_PATH })}
      goTo={goToItems({ ...props, permissions, visibleEntities }, options, roles)}
    />
  );
};
