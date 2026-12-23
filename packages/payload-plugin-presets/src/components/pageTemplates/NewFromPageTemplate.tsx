"use client";

import {
  PopupList,
  useAuth,
  useConfig,
  useListDrawer,
  useListDrawerContext,
  useRouteTransition,
  useTranslation,
} from "@payloadcms/ui";
import { useRouter } from "next/navigation";
import type { Data } from "payload";
import { formatAdminURL } from "payload/shared";

import { PAGE_TEMPLATE_QUERY_KEY } from "../../constants";
import { usePageTemplatesConfig } from "./usePageTemplatesConfig";

interface Props {
  collectionSlug: string;
}

interface PickerProps extends Props {
  templatesSlug: string;
}

function PageTemplatePicker({ collectionSlug, templatesSlug }: PickerProps) {
  "use no memo";
  const { config } = useConfig();
  const router = useRouter();
  const { startRouteTransition } = useRouteTransition();
  const { t } = useTranslation();

  const [ListDrawer, , { openDrawer, closeDrawer }] = useListDrawer({
    collectionSlugs: [templatesSlug],
    filterOptions: { [templatesSlug]: { collection: { equals: collectionSlug } } },
  });

  const createFromTemplate = ({ doc }: { doc: Data }) => {
    closeDrawer();
    const query = new URLSearchParams({ [PAGE_TEMPLATE_QUERY_KEY]: String(doc.id) });
    const createURL = formatAdminURL({
      adminRoute: config.routes.admin,
      path: `/collections/${collectionSlug}/create`,
    });
    startRouteTransition(() => router.push(`${createURL}?${query.toString()}`));
  };

  return (
    <>
      <PopupList.Button onClick={openDrawer}>
        {t("presetsPlugin:pageTemplates:newMenuItem" as never)}
      </PopupList.Button>
      <ListDrawer onSelect={createFromTemplate} allowCreate={false} enableRowSelections={false} />
    </>
  );
}

export function NewFromPageTemplate({ collectionSlug }: Props) {
  const pageTemplates = usePageTemplatesConfig();
  const { permissions } = useAuth();
  const { isInDrawer } = useListDrawerContext();
  if (!pageTemplates || isInDrawer) return null;
  const canCreateDocument = Boolean(permissions?.collections?.[collectionSlug]?.create);
  const canReadTemplates = Boolean(permissions?.collections?.[pageTemplates.slug]?.read);
  if (!canCreateDocument || !canReadTemplates) return null;
  return <PageTemplatePicker collectionSlug={collectionSlug} templatesSlug={pageTemplates.slug} />;
}
