import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeletePresetModal } from "../../src/components/blocksDrawer/DeletePresetModal";
import { PresetItem } from "../../src/components/blocksDrawer/PresetItem";

const { modal, rights, toast } = vi.hoisted(() => ({
  modal: { confirm: (): Promise<void> => Promise.resolve() },
  rights: { current: {} as { update?: true; delete?: true } },
  toast: { error: vi.fn() },
}));

vi.mock("@payloadcms/ui", () => ({
  ConfirmationModal: ({ onConfirm }: { onConfirm: () => Promise<void> }) => {
    modal.confirm = onConfirm;
    return null;
  },
  toast,
  useAuth: () => ({ permissions: { collections: { presets: rights.current } } }),
  useDocumentDrawer: () => [() => null, null, { openDrawer: vi.fn(), closeDrawer: vi.fn() }],
  useTranslation: () => ({
    t: (key: string, vars?: { name?: string }) => (vars?.name ? `${key}(${vars.name})` : key),
  }),
}));

vi.mock("@payloadcms/ui/icons/Trash", () => ({ TrashIcon: () => null }));
vi.mock("@payloadcms/ui/icons/Edit", () => ({ EditIcon: () => null }));

vi.mock("../../src/components/usePresetsConfig.js", () => ({
  usePresetsConfig: () => ({ slug: "presets" }),
}));

vi.mock("../../src/components/PresetAdminComponentCell", () => ({
  PresetAdminComponentCell: () => null,
}));

const PRESET = { id: 7, name: "Hero dark" } as never;

const renderItem = (held: { update?: true; delete?: true }) => {
  rights.current = held;
  return renderToStaticMarkup(
    <PresetItem
      mediaCollection="media"
      onDeleteRequest={vi.fn()}
      onSelect={vi.fn()}
      preset={PRESET}
    />
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
  toast.error.mockReset();
});

describe("a preset in the blocks drawer", () => {
  it("offers neither edit nor delete to a user who may only read presets", () => {
    const markup = renderItem({});

    expect(markup).toContain("Hero dark");
    expect(markup).not.toContain("edit-preset");
    expect(markup).not.toContain("remove-preset");
  });

  it("offers edit, not delete, to a user who may update but not delete presets", () => {
    const markup = renderItem({ update: true });

    expect(markup).toContain("edit-preset");
    expect(markup).not.toContain("remove-preset");
  });

  it("offers delete, not edit, to a user who may delete but not update presets", () => {
    const markup = renderItem({ delete: true });

    expect(markup).not.toContain("edit-preset");
    expect(markup).toContain("remove-preset");
  });
});

describe("deleting a preset", () => {
  const confirm = async (response: Response) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(response))
    );
    const onDeleted = vi.fn();
    renderToStaticMarkup(
      <DeletePresetModal modalSlug="delete-preset-hero" onDeleted={onDeleted} preset={PRESET} />
    );
    await modal.confirm();
    return onDeleted;
  };

  it("says in a sentence that the user may not delete the preset when the server refuses", async () => {
    const onDeleted = await confirm(Response.json({ errors: [] }, { status: 403 }));

    expect(onDeleted).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      "presetsPlugin:deletePreset:errorForbidden(Hero dark)"
    );
  });

  it("says the preset was not deleted when the request fails", async () => {
    const onDeleted = await confirm(Response.json({ errors: [] }, { status: 500 }));

    expect(onDeleted).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("presetsPlugin:deletePreset:errorFailed(Hero dark)");
  });

  it("removes the preset from the drawer when the server deletes it", async () => {
    const onDeleted = await confirm(Response.json({ doc: { id: 7 } }));

    expect(onDeleted).toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
