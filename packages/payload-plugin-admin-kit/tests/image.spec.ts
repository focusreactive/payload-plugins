import { describe, expect, it } from "vitest";

import { coverAt, thumbnailAt } from "../src/image";

const size = (name: string, width: number | null) => ({
  url: width === null ? null : `/media/${name}.jpg`,
  width,
});

const upload = {
  url: "/media/original.jpg",
  alt: "Machine",
  thumbnailURL: "/media/thumbnail.jpg",
  sizes: {
    thumbnail: size("thumbnail", 300),
    og: size("og", 1200),
    card: size("card", 900),
    wide: size("wide", 1920),
    missing: size("missing", null),
  },
};

describe("an upload's picture", () => {
  it("is the smallest size wide enough for a cover, else the original", () => {
    const srcOf = (sizes: unknown) => coverAt({ image: { ...upload, sizes } }, "image", "")?.src;

    expect(srcOf(upload.sizes)).toBe("/media/card.jpg");
    expect(srcOf({ thumbnail: upload.sizes.thumbnail })).toBe("/media/original.jpg");
    expect(srcOf({ missing: upload.sizes.missing })).toBe("/media/original.jpg");
    expect(srcOf(undefined)).toBe("/media/original.jpg");
  });

  it("is the thumbnail in a row", () => {
    expect(thumbnailAt({ image: upload }, "image", "")).toEqual({
      src: "/media/thumbnail.jpg",
      alt: "Machine",
    });
  });
});
