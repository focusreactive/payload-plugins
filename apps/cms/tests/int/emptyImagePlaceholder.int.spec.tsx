import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Media } from "@/components/media";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import { fieldOfRow } from "@/lib/visualEditing/editedRows";

const EDITED_ROWS = {
  document: { collection: "page", id: 7 },
  key: "blocks.logos-1",
  path: "blocks.2",
} as const;

const rendered = (media: ReturnType<typeof prepareMediaProps>) => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <Media {...media.data} imageProps={media.imageProps} visualEditing={media.visualEditing} />
  );
  return container;
};

describe("an empty image of a block", () => {
  it("is a placeholder of the field while the page is edited, marked so the image can be picked", () => {
    const field = fieldOfRow(EDITED_ROWS, "items.0.image.image", "items.a.image.image");
    const media = prepareMediaProps({ aspectRatio: "1/1", image: null }, field);
    const placeholder = rendered(media).firstElementChild as HTMLElement;

    expect(placeholder.getAttribute("data-ve-path")).toBe("blocks.2.items.0.image.image");
    expect(placeholder.getAttribute("data-ve-key")).toBe("blocks.logos-1.items.a.image.image");
    expect(placeholder.hasAttribute("data-ve-opens")).toBe(false);
    expect(placeholder.style.aspectRatio).toBe("1/1");
    expect(placeholder.querySelectorAll("img")).toHaveLength(1);
  });

  it("fills the box of a block that lays the image over it, with no ratio of its own, so its icon stays in the middle", () => {
    const field = fieldOfRow(EDITED_ROWS, "image", "image");
    const media = prepareMediaProps({ image: null }, field);
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(
      <Media
        {...media.data}
        className="absolute inset-0"
        imageProps={{ ...media.imageProps, fill: true }}
        visualEditing={media.visualEditing}
      />
    );
    const placeholder = container.firstElementChild as HTMLElement;

    expect(placeholder.classList.contains("absolute")).toBe(true);
    expect(placeholder.style.aspectRatio).toBe("");
  });

  it("is nothing on a page that is not edited", () => {
    const media = prepareMediaProps({ image: null }, fieldOfRow(undefined, "image", "image"));

    expect(rendered(media).innerHTML).toBe("");
  });
});
