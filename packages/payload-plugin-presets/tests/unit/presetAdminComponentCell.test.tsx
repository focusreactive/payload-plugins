// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PresetAdminComponentCell } from "../../src/components/PresetAdminComponentCell";

vi.mock("@payloadcms/ui", () => ({
  ShimmerEffect: () => null,
  useTranslation: () => ({ t: (key: string) => key }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const container = document.createElement("div");
const root = createRoot(container);

afterEach(() => act(() => root.render(null)));

describe("the preview of a preset", () => {
  it("shows the placeholder when its image file can not be loaded", () => {
    const missingFile = "https://blob.example.com/preview-hero.png";
    act(() =>
      root.render(
        <PresetAdminComponentCell isLoading={false} media={{ id: 1, url: missingFile }} />
      )
    );

    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe(missingFile);

    act(() => image?.dispatchEvent(new Event("error")));

    expect(container.querySelector("img")?.getAttribute("alt")).toBe(
      "presetsPlugin:blocksDrawer:imagePlaceholder"
    );
  });
});
