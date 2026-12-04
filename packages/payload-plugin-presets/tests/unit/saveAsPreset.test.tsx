import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SaveAsPresetCore } from "../../src/components/presetActions/BlockLabelWithPresets/SaveAsPresetCore";

const { rights } = vi.hoisted(() => ({ rights: { canCreate: false } }));

vi.mock("@payloadcms/ui", () => ({
  PopupList: { Button: () => null },
  toast: { success: vi.fn() },
  useAuth: () => ({
    user: { id: 1 },
    permissions: { collections: { presets: rights.canCreate ? { create: true } : {} } },
  }),
  useDocumentDrawer: () => [
    () => <div data-testid="save-as-preset-drawer" />,
    null,
    { openDrawer: vi.fn(), closeDrawer: vi.fn() },
  ],
  useForm: () => ({ getData: () => ({}) }),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../../src/components/usePresetsConfig.js", () => ({
  usePresetsConfig: () => ({ slug: "presets", excludeKeys: [] }),
}));

vi.mock("../../src/components/blocksDrawer/OpenDrawerContext.js", () => ({
  useOpenDrawer: () => undefined,
}));

const render = (canCreate: boolean) => {
  rights.canCreate = canCreate;
  return renderToStaticMarkup(
    <SaveAsPresetCore presetBlockData={{ blockType: "hero" } as never} rowIndex={0} />
  );
};

describe("Save as Preset", () => {
  it("is not offered to a user who may not create presets", () => {
    expect(render(false)).not.toContain("save-as-preset-drawer");
  });

  it("is offered to a user who may create presets", () => {
    expect(render(true)).toContain("save-as-preset-drawer");
  });
});
