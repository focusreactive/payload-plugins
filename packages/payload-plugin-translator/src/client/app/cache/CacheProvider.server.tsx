import type { PropsWithChildren } from "react";

import type { CollectionFacts, GlobalFacts } from "../../../types/wire/TranslateKitConfig.js";
import { deriveAbilities, routeKey } from "../../../types/wire/deriveAbilities.js";
import type { RouteRef } from "../../../types/wire/RouteRef.types.js";

import CacheProvider from "./CacheProvider.js";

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
};

/**
 * Reads the cut-off at render, after `onInit`, so the first page already hides a cut-off route's controls.
 */
export default async function CacheProviderServer({
  basePath,
  maxDocumentsPerRequest,
  collections,
  globals,
  registered,
  routeCutOff,
  children,
}: PropsWithChildren<CacheProviderSource>) {
  const cut = new Set(routeCutOff.routes().map(routeKey));
  const reachable = registered.filter((route) => !cut.has(routeKey(route)));
  return (
    <CacheProvider
      basePath={basePath}
      maxDocumentsPerRequest={maxDocumentsPerRequest}
      collections={collections}
      globals={globals}
      abilities={deriveAbilities(reachable, basePath)}
    >
      {children}
    </CacheProvider>
  );
}
