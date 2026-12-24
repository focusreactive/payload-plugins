import { getTranslation } from "@payloadcms/translations";
import type { SanitizedPermissions, VisibleEntities } from "payload";
import { formatAdminURL } from "payload/shared";

import { holds } from "../capabilities";
import { SEARCH_PATH } from "../constants";
import { kitOptions } from "../options";
import { type ActionProps, viewerReq } from "../payload-compat";
import { viewerRoles } from "../roles";
import { resolveSidebar } from "../sidebar/resolve";
import type { AdminKitOptions } from "../types";
import { createItems } from "./items";
import { type GoToItem, SearchDialog } from "./SearchDialog";

type Viewer = {
  permissions: SanitizedPermissions;
  visibleEntities: VisibleEntities;
  roles: string[];
  opensViews: boolean;
};

const goToItems = (
  { i18n, payload }: Pick<ActionProps, "i18n" | "payload">,
  options: AdminKitOptions,
  viewer: Viewer
): GoToItem[] => {
  const { permissions, visibleEntities } = viewer;
  const { config } = payload;
  const home = {
    href: formatAdminURL({ adminRoute: config.routes.admin, path: "" }),
    label: i18n.t("general:dashboard"),
  };
  if (options.sidebar) {
    const sidebar = resolveSidebar({
      options,
      config,
      ...viewer,
      i18n,
      reads: new Map(),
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
      label: getTranslation(labels.plural, i18n),
    }));
  return [home, ...collections];
};

export const SearchAction = async (props: ActionProps) => {
  const { i18n, locale, payload, permissions, user, visibleEntities } = props;
  if (!(permissions && visibleEntities && user)) {
    return null;
  }
  const req = await viewerReq({ req: props.req, payload, user, locale: locale?.code });
  if (!(await holds(req, "search"))) {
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
      goTo={goToItems(props, options, {
        permissions,
        visibleEntities,
        roles,
        opensViews: await holds(req, "openViews"),
      })}
    />
  );
};
