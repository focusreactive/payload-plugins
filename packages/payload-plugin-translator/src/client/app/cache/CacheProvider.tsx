"use client";

import { useAuth } from "@payloadcms/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { useMemo, useState, type PropsWithChildren } from "react";

import type { TranslateKitConfig } from "../../../types/wire/TranslateKitConfig";
import { userKey } from "../../../types/wire/userKey";
import {
  BulkSelectionProvider,
  SessionStorageBulkSelectionRepository,
} from "../../entities/bulk-selection/index";
import {
  CollectionDocumentsProvider,
  HttpCollectionDocumentsRepository,
} from "../../entities/collection-documents/index";
import {
  HttpTranslationRepository,
  TranslationRepositoryProvider,
} from "../../entities/translation/index";
import { createRequest } from "../../shared/api/createRequest";
import { TranslateKitConfigProvider } from "../../shared/config/index";
import { usePayloadRequest } from "../../shared/lib/payload/hooks/usePayloadRequest";
import { useApiBase } from "../../shared/lib/payload/hooks/useApiBase";
import { CacheClientProviderFactory } from "../../shared/providers/CacheClientProvider/index";
import { useRefreshOnSignIn } from "./useRefreshOnSignIn";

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

function useLastSignedInUserId(): string | null {
  const { user } = useAuth();
  const currentId = userKey(user);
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

type CacheProviderProps = PropsWithChildren<TranslateKitConfig & { rightsFor: string | null }>;

export function CacheProvider({
  basePath,
  maxDocumentsPerRequest,
  abilities,
  rights,
  collections,
  globals,
  rightsFor,
  children,
}: CacheProviderProps) {
  const config = useMemo(
    () => ({ basePath, maxDocumentsPerRequest, abilities, rights, collections, globals }),
    [basePath, maxDocumentsPerRequest, abilities, rights, collections, globals]
  );
  const [queryClient] = useState(() => new CacheClientProviderFactory().create("client"));
  useRefreshOnSignIn(queryClient, rightsFor);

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
