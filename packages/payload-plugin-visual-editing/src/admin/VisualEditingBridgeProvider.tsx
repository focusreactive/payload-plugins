"use client";

import { useConfig, useTranslation } from "@payloadcms/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import type { VeDocument } from "../shared/protocol.js";

import { adminBaseOf, defaultBuildAdminEditUrl } from "../shared/buildAdminEditUrl.js";
import { announceOpenField } from "../shared/openFieldEvent.js";
import {
  VE_ADMIN_UNLOADED_TYPE,
  VE_FOCUS_KEY_PARAM,
  VE_FOCUS_PARAM,
  VE_MESSAGE_TYPE,
} from "../shared/protocol.js";
import { documentAddressOf } from "../shared/veDocument.js";
import type { DocKind, VeAdminUnloadedMessage } from "../shared/protocol.js";
import type { VeOpenFieldMessage } from "../shared/protocol.js";
import { endWalks, expandAndFocus, expandAndShow } from "./expandAndFocus.js";
import { messagesOf, TRANSLATION_NAMESPACE } from "../translations/translate.js";
import { answerFrameHellos } from "./frameSettings.js";
import { createLeftPreviewPages, ROW_CAPABILITIES } from "./leftPreviewPages.js";
import { openDocumentOf } from "./openField/openDocument.js";
import { createOpenForms, currentFormPathOf, OpenFormsContext } from "./openField/openForms.js";
import type { OpenForms } from "./openField/openForms.js";
import { parseFieldPath } from "./parseFieldPath.js";
import { isFromAdminOrPreviewPage, PreviewPagesContext } from "./previewPages.js";
import type { AnnouncePreviewPage, PreviewPage } from "./previewPages.js";
import { resolveContainerChain } from "./resolveContainerChain.js";
import type { ContainerInstruction, ResolverField } from "./resolveContainerChain.js";
import { useAdminApiUrl } from "./useAdminApiUrl.js";

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

const decoded = (segment: string): string => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

const makeLocators = (adminBasePath: string) => {
  const base = escapeRegex(adminBaseOf(adminBasePath));
  const collectionRe = new RegExp(`^${base}/collections/([^/]+)/([^/?#]+)`, "u");
  const globalRe = new RegExp(`^${base}/globals/([^/?#]+)`, "u");

  const currentCollectionLocation = (): { slug: string; id: string } | null => {
    const match = window.location.pathname.match(collectionRe);
    if (!match) return null;
    const [, slug, id] = match;
    if (!slug || !id) return null;
    return { id: decoded(id), slug: decoded(slug) };
  };

  const currentGlobalSlug = (): string | null => {
    const match = window.location.pathname.match(globalRe);
    return match?.[1] ? decoded(match[1]) : null;
  };

  const navigateAndFocus = (message: VeOpenFieldMessage): void => {
    const url = defaultBuildAdminEditUrl({
      adminBasePath,
      collectionSlug: message.collectionSlug,
      docId: message.docId,
      key: message.key,
      kind: message.kind,
      locale: message.locale,
      path: message.path,
    });
    window.open(url, "_blank", "noopener");
  };

  return { currentCollectionLocation, currentGlobalSlug, navigateAndFocus };
};

const fallbackResolution = (
  path: string
): { chain: ContainerInstruction[]; fieldId: string | null } => {
  const { rowIds, fieldId } = parseFieldPath(path);
  return {
    chain: rowIds.map((rowContainerId) => ({ kind: "row", rowContainerId }) as const),
    fieldId,
  };
};

type EntityFieldsLookup = (kind: DocKind, slug: string) => ResolverField[] | null;

type FocusTarget = { docId?: string; locale?: string; takesFocus?: boolean };

const focusFieldPath = async (
  path: string,
  kind: DocKind,
  slug: string,
  getFields: EntityFieldsLookup,
  target: FocusTarget = {}
): Promise<void> => {
  const openedByAnotherComponent = announceOpenField({
    path,
    ...(kind === "collection" ? { collectionSlug: slug } : { globalSlug: slug }),
    ...(target.docId === undefined ? {} : { docId: target.docId }),
    ...(target.locale === undefined ? {} : { locale: target.locale }),
  });
  if (openedByAnotherComponent) return;
  const fields = getFields(kind, slug);
  const chainResult = fields !== null ? resolveContainerChain(path, fields) : null;
  const resolved = chainResult ?? fallbackResolution(path);
  const reveal = target.takesFocus === false ? expandAndShow : expandAndFocus;
  await reveal(resolved.chain, resolved.fieldId);
};

const FOCUS_PARAMS = [VE_FOCUS_PARAM, VE_FOCUS_KEY_PARAM];

const forgetFocusParam = (): void => {
  const url = new URL(window.location.href);
  if (!FOCUS_PARAMS.some((param) => url.searchParams.has(param))) return;
  for (const param of FOCUS_PARAMS) url.searchParams.delete(param);
  window.history.replaceState(null, "", url.toString());
};

type LinkedField = { path: string; key?: string };

const focusFieldOnceFormIsOpen = async (
  openForms: OpenForms,
  document: VeDocument,
  { key, path }: LinkedField,
  getFields: EntityFieldsLookup
): Promise<void> => {
  try {
    await openForms.whenOpen(document);
    const message: VeOpenFieldMessage = {
      ...document,
      ...(key !== undefined && { key }),
      path,
      type: VE_MESSAGE_TYPE,
    };
    const formPath = currentFormPathOf(message, openForms.forms);
    await focusFieldPath(formPath, document.kind, document.collectionSlug, getFields, {
      ...(document.docId === undefined ? {} : { docId: document.docId }),
    });
  } finally {
    forgetFocusParam();
  }
};

export function VisualEditingBridgeProvider({
  adminBasePath = "/admin",
  children,
  rowOperations = false,
}: {
  adminBasePath?: string;
  children: React.ReactNode;
  rowOperations?: boolean;
}) {
  const { getEntityConfig } = useConfig();
  const { i18n } = useTranslation();
  const messages = (i18n.translations as Record<string, unknown>)[TRANSLATION_NAMESPACE];
  const frames = useRef<ReturnType<typeof answerFrameHellos> | null>(null);
  const apiUrl = useAdminApiUrl();
  const latestApiUrl = useRef(apiUrl);
  latestApiUrl.current = apiUrl;
  const [openForms] = useState(createOpenForms);
  const [previewPages] = useState(() => new Set<PreviewPage>());
  const [leftPages] = useState(() =>
    createLeftPreviewPages({
      apiUrl: () => latestApiUrl.current,
      openDocuments: () => openForms.documents(),
      supports: rowOperations ? ROW_CAPABILITIES : [],
    })
  );
  const [linkedFocus] = useState(() => ({ started: false }));

  const announcePreviewPage = useCallback<AnnouncePreviewPage>(
    (page) => {
      previewPages.add(page);
      frames.current?.tellPreviewPage(page);
      leftPages.return(page);
      return () => {
        previewPages.delete(page);
        leftPages.leave(page);
      };
    },
    [leftPages, previewPages]
  );

  useEffect(() => {
    const hearLeftPages = (event: MessageEvent) => {
      leftPages.hear(event);
    };
    window.addEventListener("message", hearLeftPages);
    return () => window.removeEventListener("message", hearLeftPages);
  }, [leftPages]);

  useEffect(() => openForms.subscribe(() => leftPages.tellOpenForms()), [leftPages, openForms]);

  useEffect(() => {
    const tellPreviewPagesTheAdminUnloads = () => {
      const unloaded: VeAdminUnloadedMessage = { type: VE_ADMIN_UNLOADED_TYPE };
      for (const { getWindow, origin } of previewPages) getWindow()?.postMessage(unloaded, origin);
      leftPages.tell(unloaded);
    };
    window.addEventListener("pagehide", tellPreviewPagesTheAdminUnloads);
    return () => window.removeEventListener("pagehide", tellPreviewPagesTheAdminUnloads);
  }, [leftPages, previewPages]);

  useEffect(() => {
    const { currentCollectionLocation, currentGlobalSlug, navigateAndFocus } =
      makeLocators(adminBasePath);

    const documentOfLocation = (): VeDocument | null =>
      openDocumentOf({
        collectionSlug: currentCollectionLocation()?.slug,
        globalSlug: currentGlobalSlug() ?? undefined,
        id: currentCollectionLocation()?.id,
      });

    const getFields: EntityFieldsLookup = (kind, slug) => {
      try {
        const entity =
          kind === "collection"
            ? getEntityConfig({ collectionSlug: slug })
            : getEntityConfig({ globalSlug: slug });
        return (entity?.fields ?? null) as ResolverField[] | null;
      } catch {
        return null;
      }
    };

    const focusParams = new URL(window.location.href).searchParams;
    const focusPath = focusParams.get(VE_FOCUS_PARAM);
    const focusKey = focusParams.get(VE_FOCUS_KEY_PARAM) ?? undefined;
    const linked = documentOfLocation();
    if (focusPath && !linked) forgetFocusParam();
    if (focusPath && linked && !linkedFocus.started) {
      linkedFocus.started = true;
      const field = { path: focusPath, ...(focusKey !== undefined && { key: focusKey }) };
      void focusFieldOnceFormIsOpen(openForms, linked, field, getFields);
    }

    const isOpenInADrawer = (message: VeOpenFieldMessage): boolean => {
      const address = documentAddressOf(message);
      return [...openForms.forms].some(({ document }) => documentAddressOf(document) === address);
    };

    const focusInTheDrawer = (message: VeOpenFieldMessage, takesFocus: boolean) =>
      focusFieldPath(
        currentFormPathOf(message, openForms.forms),
        message.kind,
        message.collectionSlug,
        getFields,
        {
          ...(message.docId === undefined ? {} : { docId: message.docId }),
          locale: message.locale,
          takesFocus,
        }
      );

    const handle = (event: MessageEvent) => {
      if (!isFromAdminOrPreviewPage(event, window.location.origin, previewPages)) return;
      const data = event.data as VeOpenFieldMessage | undefined;
      if (!data || data.type !== VE_MESSAGE_TYPE) return;
      const takesFocus = data.focus !== false;
      const openElsewhere = () => {
        if (!isOpenInADrawer(data)) {
          if (takesFocus) navigateAndFocus(data);
        } else if (data.path) {
          void focusInTheDrawer(data, takesFocus);
        }
      };

      if (data.kind === "collection") {
        const current = currentCollectionLocation();
        const wrongCollection = current?.slug !== data.collectionSlug;
        const wrongDoc = data.docId !== undefined && current?.id !== data.docId;
        if (!current || wrongCollection || wrongDoc) {
          openElsewhere();
          return;
        }
        void focusFieldPath(
          currentFormPathOf(data, openForms.forms),
          "collection",
          data.collectionSlug,
          getFields,
          { docId: current.id, locale: data.locale, takesFocus }
        );
        return;
      }

      if (data.kind === "global") {
        const slug = currentGlobalSlug();
        if (slug !== data.collectionSlug) {
          openElsewhere();
          return;
        }
        void focusFieldPath(
          currentFormPathOf(data, openForms.forms),
          "global",
          data.collectionSlug,
          getFields,
          { locale: data.locale, takesFocus }
        );
      }
    };

    window.addEventListener("message", handle);
    return () => window.removeEventListener("message", handle);
  }, [getEntityConfig, adminBasePath, openForms, previewPages, linkedFocus]);

  useEffect(() => {
    const bridge = answerFrameHellos(window, previewPages);
    frames.current = bridge;
    return () => {
      bridge.dispose();
      frames.current = null;
    };
  }, [previewPages]);

  useEffect(() => {
    const translated = messagesOf(messages);
    const bridge = frames.current;
    bridge?.setTranslations(
      translated ? { language: i18n.language, messages: translated } : undefined
    );
    for (const page of previewPages) bridge?.tellPreviewPage(page);
  }, [i18n.language, messages, previewPages]);

  useEffect(() => endWalks, []);

  return (
    <PreviewPagesContext.Provider value={announcePreviewPage}>
      <OpenFormsContext.Provider value={openForms}>{children}</OpenFormsContext.Provider>
    </PreviewPagesContext.Provider>
  );
}
