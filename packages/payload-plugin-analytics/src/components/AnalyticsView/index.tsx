import "./admin.css";

import type { ComponentType } from "react";
import type { AdminViewServerProps } from "payload";
import { DefaultTemplate } from "@payloadcms/next/templates";
import { Gutter } from "@payloadcms/ui";
import { getFromImportMap } from "payload/shared";
import { notFound } from "next/navigation";
import SetAnalyticsStepNav from "./SetAnalyticsStepNav";
import { AnalyticsShell } from "./AnalyticsShell";
import { getResolvedBlockRegistry, getResolvedLayout, getPluginConfig } from "../../config";
import { canViewAnalytics } from "../../utils/access/canViewAnalytics";
import { BUILTIN_LEAD_ACTIONS_BLOCK_IDS, BUILTIN_OVERVIEW_BLOCK_IDS } from "../../constants/layout";

const BUILTIN_BLOCK_IDS = new Set<string>([
  ...BUILTIN_OVERVIEW_BLOCK_IDS,
  ...BUILTIN_LEAD_ACTIONS_BLOCK_IDS,
]);

export default async function AnalyticsView({
  initPageResult,
  params,
  searchParams,
}: AdminViewServerProps) {
  const { req, permissions, locale, visibleEntities } = initPageResult;
  const { i18n, payload, user } = req;

  if (!(await canViewAnalytics(req))) notFound();

  const viewActions = [...(payload.config.admin?.components?.actions ?? [])].reverse();
  const title = i18n.t("analytics:title" as never);

  const resolved = getResolvedLayout();
  const registry = getResolvedBlockRegistry();
  const sessionsEnabled = await canViewAnalytics(req, "viewSessions");
  const abEnabled = Boolean(getPluginConfig().ab) && (await canViewAnalytics(req, "viewAbResults"));

  const blockComponents: Record<string, ComponentType<Record<string, unknown>>> = {};
  const clientRegistry: Record<string, { hasFetch: boolean }> = {};

  for (const [id, def] of Object.entries(registry)) {
    clientRegistry[id] = { hasFetch: Boolean(def.fetch) };
    if (BUILTIN_BLOCK_IDS.has(id) || !def.component) continue;

    const resolvedComponent = getFromImportMap<ComponentType<Record<string, unknown>> | undefined>({
      importMap: payload.importMap,
      PayloadComponent: def.component,
      schemaPath: "",
      silent: true,
    });

    if (resolvedComponent) blockComponents[id] = resolvedComponent;
  }

  let SessionsTabComponent: ComponentType<Record<string, unknown>> | null = null;
  if (resolved.sessionsTabComponent) {
    SessionsTabComponent =
      getFromImportMap<ComponentType<Record<string, unknown>> | undefined>({
        importMap: payload.importMap,
        PayloadComponent: resolved.sessionsTabComponent,
        schemaPath: "",
        silent: true,
      }) ?? null;
  }

  return (
    <DefaultTemplate
      req={req}
      i18n={i18n}
      locale={locale}
      params={params}
      payload={payload}
      permissions={permissions}
      searchParams={searchParams}
      user={user || undefined}
      visibleEntities={visibleEntities}
      viewActions={viewActions}
    >
      <SetAnalyticsStepNav label={title} />

      <Gutter>
        <AnalyticsShell
          title={title}
          layout={resolved}
          clientRegistry={clientRegistry}
          blockComponents={blockComponents}
          SessionsTabComponent={SessionsTabComponent}
          sessionsEnabled={sessionsEnabled}
          abEnabled={abEnabled}
        />
      </Gutter>
    </DefaultTemplate>
  );
}
