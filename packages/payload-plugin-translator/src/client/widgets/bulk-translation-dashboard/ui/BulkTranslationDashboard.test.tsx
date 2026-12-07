// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import BulkTranslationDashboard from "./BulkTranslationDashboard.js";

const { access, queue, toast } = vi.hoisted(() => ({
  access: { translateInBulk: true, update: true },
  queue: vi.fn(),
  toast: { error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@payloadcms/ui", () => ({
  toast,
  useAuth: () => ({
    permissions: { collections: { posts: access.update ? { update: true } : {} } },
  }),
  useLocale: () => ({ code: "en" }),
  useSelection: () => ({ selectAll: "none", count: 3, totalDocs: 10, selectedIDs: [1, 2, 3] }),
}));

vi.mock("@payloadcms/ui/providers/Selection", () => ({
  SelectAllStatus: { AllAvailable: "allAvailable" },
}));

vi.mock("../../../entities/translation/index.js", () => ({
  AutoTranslateMarker: () => null,
  deriveCollectionPanelStatus: () => null,
  TranslationsApi: {
    useTranslatorCapabilities: () => ({
      translate: true,
      translateInBulk: access.translateInBulk,
      publish: false,
      manageJobs: false,
    }),
    useQueueDocumentTranslation: () => ({ mutateAsync: queue }),
    useCollectionTranslationStatus: () => ({ data: undefined, error: null, isPending: false }),
  },
}));

vi.mock("../../../features/collection-translation-form/index.js", () => ({
  CollectionTranslationForm: ({ onSubmit }: { onSubmit: (values: object) => void }) => (
    <button type="button" onClick={() => onSubmit({})}>
      Queue
    </button>
  ),
  FORM_FIELDS: {},
}));

vi.mock("../../../features/collection-translation-form/index.client.js", () => ({
  CollectionTranslationFormModel: { useForm: () => ({ form: {} }) },
}));

vi.mock("../../../features/collection-translation-popup/index.js", () => ({
  default: ({ children }: { children: ReactNode }) => (
    <div>
      <button type="button">Translate</button>
      {children}
    </div>
  ),
}));

vi.mock("../../../features/collection-translation-progress/index.js", () => ({
  CollectionTranslationProgress: () => null,
}));

vi.mock("../../../shared/lib/payload/hooks/useCollectionDashboardUrlParams.js", () => ({
  useCollectionDashboardUrlParams: () => ({ collection: "posts" }),
}));

const show = (held: Partial<typeof access>) => {
  Object.assign(access, { translateInBulk: true, update: true }, held);
  render(
    <BulkTranslationDashboard hasDrafts={false} autoTranslate={null} targetSelection="single" />
  );
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the bulk translation dashboard", () => {
  it("is not offered on a collection the user may not update, even with the bulk capabilities", () => {
    show({ update: false });
    expect(screen.queryByRole("button", { name: "Translate" })).toBeNull();
  });

  it("is not offered without the bulk capability", () => {
    show({ translateInBulk: false });
    expect(screen.queryByRole("button", { name: "Translate" })).toBeNull();
  });

  it("says how many of the selected documents it queued when the user may not edit them all", async () => {
    queue.mockResolvedValue({ queued: 1, documents: 1 });
    show({});

    fireEvent.click(screen.getByRole("button", { name: "Queue" }));

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        "Queued 1 of 3 selected documents: you may not edit the other 2."
      )
    );
  });
});
