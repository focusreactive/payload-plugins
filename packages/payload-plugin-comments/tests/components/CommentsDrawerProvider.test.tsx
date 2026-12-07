import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CommentsDrawerProvider,
  useCommentsDrawer,
} from "../../src/providers/CommentsDrawerProvider";

const { canView, openModal } = vi.hoisted(() => ({
  canView: { current: false },
  openModal: vi.fn(),
}));

vi.mock("@payloadcms/ui", () => ({
  useDrawerSlug: (slug: string) => slug,
  useModal: () => ({ openModal, modalState: {} }),
}));

vi.mock("../../src/api/queries/useCapabilitiesQuery", () => ({
  useCapabilities: () => ({
    view: canView.current,
    comment: canView.current,
    resolve: false,
    moderate: false,
  }),
}));

const openBoth = () => {
  function Opener() {
    const { open, openForField } = useCommentsDrawer();
    open();
    openForField("title", "Title");
    return null;
  }
  renderToStaticMarkup(
    <CommentsDrawerProvider>
      <Opener />
    </CommentsDrawerProvider>
  );
};

afterEach(() => {
  canView.current = false;
  openModal.mockClear();
});

describe("CommentsDrawerProvider", () => {
  it("opens no drawer for a user without the view capability, so no empty layer is left on the page", () => {
    openBoth();
    expect(openModal).not.toHaveBeenCalled();
  });

  it("opens the drawer for a user with the view capability", () => {
    canView.current = true;
    openBoth();
    expect(openModal).toHaveBeenCalledTimes(2);
  });
});
