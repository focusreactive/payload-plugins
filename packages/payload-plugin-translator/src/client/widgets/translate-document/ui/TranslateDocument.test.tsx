// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import TranslateDocument from "./TranslateDocument.js";

const { access } = vi.hoisted(() => ({
  access: { translate: true, hasSavePermission: true },
}));

vi.mock("@payloadcms/ui", () => ({
  toast: { error: vi.fn() },
  useDocumentInfo: () => ({ hasSavePermission: access.hasSavePermission }),
  useLocale: () => ({ code: "en" }),
}));

vi.mock("../../../entities/translation/index.js", () => ({
  AutoTranslateMarker: () => null,
  TranslationStatusList: () => null,
  buildTranslationStatusRows: () => [],
  deriveDocumentRunStatus: () => null,
  derivePanelStatus: () => null,
  TranslationsApi: {
    useTranslatorCapabilities: () => ({
      translate: access.translate,
      translateInBulk: false,
      publish: false,
      manageJobs: false,
    }),
    useQueueDocumentTranslation: () => ({ mutateAsync: vi.fn() }),
    useDocumentTranslation: () => ({ data: undefined, error: null, isLoading: false }),
    useDocumentStaleness: () => ({ data: undefined }),
  },
}));

vi.mock("../../../features/open-document-translation-popup/index.js", () => ({
  OpenDocumentTranslationPopup: () => <button type="button">Translate</button>,
}));

vi.mock("../../../features/translate-document-form/index.js", () => ({
  DocumentTranslationForm: () => null,
  FORM_FIELDS: {},
}));

vi.mock("../../../features/translate-document-form/index.client.js", () => ({
  DocumentTranslationFormModel: { useForm: () => ({ form: {} }) },
}));

vi.mock("../../../shared/lib/payload/hooks/useCollectionDocumentUrlParams.js", () => ({
  useCollectionDocumentUrlParams: () => ({ collection: "pages", id: "1" }),
}));

const show = (held: Partial<typeof access>) => {
  Object.assign(access, { translate: true, hasSavePermission: true }, held);
  render(<TranslateDocument hasDrafts={false} autoTranslate={null} targetSelection="single" />);
};

afterEach(cleanup);

describe("the document translation control", () => {
  it("is not offered on a document the user may not update, even with the translate capability", () => {
    show({ hasSavePermission: false });
    expect(screen.queryByRole("button", { name: "Translate" })).toBeNull();
  });

  it("is not offered without the translate capability", () => {
    show({ translate: false });
    expect(screen.queryByRole("button", { name: "Translate" })).toBeNull();
  });

  it("is offered with the capability and the right to update the document", () => {
    show({});
    expect(screen.getByRole("button", { name: "Translate" })).toBeTruthy();
  });
});
