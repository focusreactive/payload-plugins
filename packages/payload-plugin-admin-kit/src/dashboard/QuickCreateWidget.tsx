import { Button } from "@payloadcms/ui";
import type { PayloadRequest, SanitizedPermissions, WidgetServerProps } from "payload";

import { kitOptions } from "../options.js";
import type { LegacyAdminKitOptions } from "../types.js";
import { WidgetFrame } from "../ui/WidgetFrame.js";
import {
  adminHref,
  canCreate,
  canRead,
  collectionName,
  translate,
  visibleCollections,
} from "./shared.js";

export const quickCreateLinks = (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined
): { slug: string; href: string; label: string }[] => {
  const visible = visibleCollections(req).map(({ slug }) => slug);
  const slugs =
    (kitOptions(req.payload.config) as LegacyAdminKitOptions).dashboard?.quickCreate ?? visible;
  return slugs
    .filter(
      (slug) => visible.includes(slug) && canRead(permissions, slug) && canCreate(permissions, slug)
    )
    .map((slug) => ({
      slug,
      href: adminHref(req, `/collections/${slug}/create`),
      label: collectionName(req, slug, "singular"),
    }));
};

export const QuickCreateWidget = ({ req, permissions }: WidgetServerProps) => {
  const t = translate(req);
  const links = quickCreateLinks(req, permissions);
  return (
    <WidgetFrame empty={t("quickCreateEmpty")} title={t("quickCreateTitle")}>
      {links.length > 0 ? (
        <ul className="admin-kit-quick-create">
          {links.map((link) => (
            <li key={link.slug}>
              <Button buttonStyle="secondary" el="link" size="small" url={link.href}>
                {t("quickCreateItem", { label: link.label })}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </WidgetFrame>
  );
};
