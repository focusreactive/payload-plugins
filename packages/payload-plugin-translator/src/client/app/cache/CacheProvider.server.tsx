import { headers as getHeaders } from "next/headers";
import type { Payload, PayloadRequest } from "payload";
import type { PropsWithChildren } from "react";

import { holdsGateInPanel } from "../../../server/shared/access/panelGate";
import type { PanelCollaborators } from "../../../server/shared/access/PanelCollaborators.types";
import { isNavigationSignal } from "../../../server/shared/access/askGate";
import { panelPrincipal } from "../../../server/shared/access/panelPrincipal";
import { livePanel } from "../../../server/shared/access/livePanel";
import type { TranslatorGate } from "../../../types/TranslatorAccess.types";
import type { CollectionFacts, GlobalFacts } from "../../../types/wire/TranslateKitConfig";
import type { UserRights } from "../../../types/wire/UserRights.types";
import { deriveAbilities, routeKey } from "../../../types/wire/deriveAbilities";
import type { RouteRef } from "../../../types/wire/RouteRef.types";
import { userKey } from "../../../types/wire/userKey";

import { CacheProvider } from "./CacheProvider";

export type CacheProviderSource = {
  basePath: string;
  maxDocumentsPerRequest: number;
  collections: Readonly<Record<string, CollectionFacts>>;
  globals: Readonly<Record<string, GlobalFacts>>;
  /**
   * The routes registered when the config was built, before the `onInit` cut-off.
   */
  registered: readonly RouteRef[];
  /**
   * The routes `onInit` found answered by Payload's router instead.
   */
  routeCutOff: { routes(): readonly RouteRef[] };
  rightGates: Readonly<Record<keyof UserRights, TranslatorGate | undefined>>;
};

type FromPayload = { payload: Payload; i18n?: PayloadRequest["i18n"] };

async function rightsOwner(
  panel: Parameters<typeof panelPrincipal>[0],
  collaborators: PanelCollaborators
): Promise<string | null> {
  try {
    return userKey(await panelPrincipal(panel, collaborators));
  } catch (error) {
    if (isNavigationSignal(error)) throw error;
    return null;
  }
}

/**
 * Reads the cut-off at render, after `onInit`, so the first page already hides a cut-off route's controls.
 */
export default async function CacheProviderServer(
  {
    basePath,
    maxDocumentsPerRequest,
    collections,
    globals,
    registered,
    routeCutOff,
    rightGates,
    payload,
    i18n,
    children,
  }: PropsWithChildren<CacheProviderSource & FromPayload>,
  collaborators: PanelCollaborators = livePanel
) {
  const panel = { headers: await getHeaders(), payload, i18n };
  const holds = async (gate: TranslatorGate | undefined) => {
    return gate !== undefined && (await holdsGateInPanel(gate, panel, collaborators));
  };
  const [translate, manageJobs] = await Promise.all([
    holds(rightGates.translate),
    holds(rightGates.manageJobs),
  ]);
  const rights: UserRights = { translate, manageJobs };
  const rightsFor = await rightsOwner(panel, collaborators);
  const cut = new Set(routeCutOff.routes().map(routeKey));
  const reachable = registered.filter((route) => !cut.has(routeKey(route)));
  return (
    <CacheProvider
      basePath={basePath}
      maxDocumentsPerRequest={maxDocumentsPerRequest}
      collections={collections}
      globals={globals}
      abilities={deriveAbilities(reachable, basePath)}
      rights={rights}
      rightsFor={rightsFor}
    >
      {children}
    </CacheProvider>
  );
}
