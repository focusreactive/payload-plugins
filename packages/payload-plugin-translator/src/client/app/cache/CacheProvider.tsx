"use client";

import { useAuth } from "@payloadcms/ui";
import type { ClientUser } from "payload";
import { QueryClientProvider } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { PropsWithChildren } from "react";

import type { TranslateKitConfig } from "../../../types/wire/TranslateKitConfig.js";
import {
  BulkSelectionProvider,
  SessionStorageBulkSelectionRepository,
} from "../../entities/bulk-selection/index.js";
import {
  CollectionDocumentsProvider,
  HttpCollectionDocumentsRepository,
} from "../../entities/collection-documents/index.js";
import {
  HttpTranslationRepository,
  TranslationRepositoryProvider,
} from "../../entities/translation/index.js";
import { createRequest } from "../../shared/api/createRequest.js";
import { TranslateKitConfigProvider } from "../../shared/config/index.js";
import { usePayloadRequest } from "../../shared/lib/payload/hooks/usePayloadRequest.js";
import { useApiBase } from "../../shared/lib/payload/hooks/useApiBase.js";
import { CacheClientProviderFactory } from "../../shared/providers/CacheClientProvider/index.js";
import { useRefreshOnSignIn } from "./useRefreshOnSignIn.js";

/** Under the config provider, because the API base reads the plugin's `basePath` from it. */
function HttpRepositoryProvider({ children }: PropsWithChildren) {
  const baseURL = useApiBase();
  const repository = useMemo(
    () => new HttpTranslationRepository(createRequest({ baseURL })),
    [baseURL]
  );
  return (
    <TranslationRepositoryProvider repository={repository}>
      {children}
    </TranslationRepositoryProvider>
  );
}

function DocumentsRepositoryProvider({ children }: PropsWithChildren) {
  const baseURL = useApiBase();
  const payloadRest = usePayloadRequest();
  const repository = useMemo(
    () =>
      new HttpCollectionDocumentsRepository({
        plugin: createRequest({ baseURL }),
        payloadRest,
      }),
    [baseURL, payloadRest]
  );
  return (
    <CollectionDocumentsProvider repository={repository}>{children}</CollectionDocumentsProvider>
  );
}

function ownerOf(user: ClientUser | null | undefined): string | null {
  if (user?.id === undefined) return null;
  return typeof user.collection === "string" ? `${user.collection}:${user.id}` : String(user.id);
}

function useLastSignedInUserId(): string | null {
  const { user } = useAuth();
  const currentId = ownerOf(user);
  const [userId, setUserId] = useState(currentId);
  if (currentId !== null && currentId !== userId) setUserId(currentId);
  return userId;
}

function SelectionProvider({ children }: PropsWithChildren) {
  const userId = useLastSignedInUserId();
  const repository = useMemo(() => new SessionStorageBulkSelectionRepository(userId), [userId]);
  return (
    <BulkSelectionProvider repository={repository} userId={userId}>
      {children}
    </BulkSelectionProvider>
  );
}

type CacheProviderProps = PropsWithChildren<TranslateKitConfig>;

export function CacheProvider({
  basePath,
  maxDocumentsPerRequest,
  abilities,
  rights,
  collections,
  globals,
  children,
}: CacheProviderProps) {
  const config = useMemo(
    () => ({ basePath, maxDocumentsPerRequest, abilities, rights, collections, globals }),
    [basePath, maxDocumentsPerRequest, abilities, rights, collections, globals]
  );
  const [queryClient] = useState(() => new CacheClientProviderFactory().create("client"));
  useRefreshOnSignIn(queryClient);

  return (
    <TranslateKitConfigProvider config={config}>
      <HttpRepositoryProvider>
        <QueryClientProvider client={queryClient}>
          <DocumentsRepositoryProvider>
            <SelectionProvider>{children}</SelectionProvider>
          </DocumentsRepositoryProvider>
        </QueryClientProvider>
      </HttpRepositoryProvider>
    </TranslateKitConfigProvider>
  );
}

export default CacheProvider;
