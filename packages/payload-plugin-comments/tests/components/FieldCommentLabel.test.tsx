import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FieldCommentLabel } from "../../src/components/FieldCommentLabel";

const NONE = { view: false, comment: false, resolve: false, moderate: false };

const { held, openComments } = vi.hoisted(() => ({
  held: { current: { view: false, comment: false, resolve: false, moderate: false } },
  openComments: { current: [] as unknown[] },
}));

vi.mock("@payloadcms/ui", () => ({
  FieldLabel: ({ label }: { label: string }) => <label>{label}</label>,
  useAuth: () => ({ user: { id: 1 } }),
  useEditDepth: () => 1,
  useForm: () => ({ uuid: "form" }),
  useLocale: () => ({ code: "en" }),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../../src/api/queries/useCapabilitiesQuery", () => ({
  useCapabilities: () => held.current,
}));

vi.mock("../../src/api/queries/useCommentsQuery", () => ({
  useCommentsQuery: () => ({ data: openComments.current }),
}));

vi.mock("../../src/api/queries/useFieldLabelsQuery", () => ({
  useFieldLabelsQuery: () => ({ data: {} }),
}));

vi.mock("../../src/providers/CommentsProvider", () => ({
  useComments: () => ({
    mode: "document",
    queryContext: {},
    collectionSlug: "pages",
    documentId: 1,
    globalSlug: null,
  }),
}));

vi.mock("../../src/providers/CommentsDrawerProvider", () => ({
  useCommentsDrawer: () => ({ openForField: vi.fn() }),
}));

vi.mock("../../src/providers/CommentsFilterProvider", () => ({
  useCommentsFilter: () => ({ filters: {} }),
}));

vi.mock("../../src/components/FieldCommentLabel/hooks/useFieldBreadcrumb", () => ({
  useFieldBreadcrumb: () => "Title",
}));

vi.mock("../../src/components/FieldCommentLabel/hooks/useStablePath", () => ({
  useStablePath: (path: string) => path,
}));

const render = () =>
  renderToStaticMarkup(
    <FieldCommentLabel
      field={{ name: "title", type: "text", label: "Title" } as never}
      path="title"
    />
  );

afterEach(() => {
  held.current = NONE;
  openComments.current = [];
});

describe("FieldCommentLabel", () => {
  it("offers no comment control to a user without the view capability", () => {
    expect(render()).not.toContain("<button");
  });

  it("offers no add control to a user who may read comments but not write them", () => {
    held.current = { ...NONE, view: true };
    expect(render()).not.toContain('title="comments:add"');
  });

  it("offers the add control to a user who may read and write comments", () => {
    held.current = { ...NONE, view: true, comment: true };
    expect(render()).toContain('title="comments:add"');
  });
});
