"use client";

import { type ReactNode, Suspense } from "react";
import { useConfig } from "@payloadcms/ui";
import { useCapabilities } from "../../api/queries/useCapabilitiesQuery";
import { CommentsDrawer } from "../../components/CommentsDrawer";
import { CommentsDrawerProvider, useCommentsDrawer } from "../CommentsDrawerProvider";
import { CommentsFilterProvider } from "../CommentsFilterProvider";
import { CommentsProvider } from "../CommentsProvider";
import { CommentsQueryClientProvider } from "../CommentsQueryClientProvider";
import { UnreadMentionsProvider } from "../UnreadMentionsProvider";
import type { CommentsPluginConfigStorage } from "../../types";

import "../../styles.css";

interface Props {
  children: ReactNode;
}

function CommentsDrawerHost() {
  const { slug } = useCommentsDrawer();
  const { view: canView } = useCapabilities();

  return canView ? <CommentsDrawer slug={slug} /> : null;
}

export function CommentsProviderWrapper({ children }: Props) {
  const { config } = useConfig();

  const pluginConfig = config.admin?.custom?.commentsPlugin as
    | CommentsPluginConfigStorage
    | undefined;
  const usernameFieldRawPath = pluginConfig?.usernameFieldPath;
  const usernameFieldPath = usernameFieldRawPath === "" ? undefined : usernameFieldRawPath;

  return (
    <CommentsQueryClientProvider>
      <CommentsProvider usernameFieldPath={usernameFieldPath}>
        <CommentsDrawerProvider>
          <CommentsFilterProvider>
            <UnreadMentionsProvider>
              {children}
              <Suspense fallback={null}>
                <CommentsDrawerHost />
              </Suspense>
            </UnreadMentionsProvider>
          </CommentsFilterProvider>
        </CommentsDrawerProvider>
      </CommentsProvider>
    </CommentsQueryClientProvider>
  );
}
