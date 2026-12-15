import type { CollectionSlug } from "payload";
import type { Mode } from "../../types";
import { EXCLUDED_ADMIN_ROUTES } from "../../constants";

interface ModeData {
  mode: Mode;
  collectionSlug: CollectionSlug | null;
  documentId: number | null;
  globalSlug: string | null;
}

interface Commentable {
  collections?: string[];
  globals?: string[];
}

const GLOBAL_MODE: ModeData = {
  mode: "global",
  collectionSlug: null,
  documentId: null,
  globalSlug: null,
};

export function defineModeByPathname(pathname: string, commentable: Commentable): ModeData {
  if (EXCLUDED_ADMIN_ROUTES.some((route) => pathname?.startsWith(route))) {
    return GLOBAL_MODE;
  }

  const documentModeMatch = pathname?.match(/\/admin\/collections\/([^/]+)\/(\d+)/u);
  if (documentModeMatch && commentable.collections?.includes(documentModeMatch[1] as string)) {
    return {
      mode: "document",
      collectionSlug: documentModeMatch[1] as CollectionSlug,
      documentId: Number(documentModeMatch[2]),
      globalSlug: null,
    };
  }

  const globalDocumentMatch = pathname?.match(/\/admin\/globals\/([^/]+)$/u);
  if (globalDocumentMatch && commentable.globals?.includes(globalDocumentMatch[1] as string)) {
    return {
      mode: "global-document",
      globalSlug: globalDocumentMatch[1] ?? null,
      collectionSlug: null,
      documentId: null,
    };
  }

  return GLOBAL_MODE;
}
