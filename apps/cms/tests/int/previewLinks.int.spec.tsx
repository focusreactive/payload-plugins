import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PreviewLinks } from "@/components/shared/Link/previewLinks";
import { NextLink } from "@/components/shared/NextLink";

const prefetchOf = vi.hoisted(() => [] as unknown[]);

vi.mock("next/link", () => ({
  default: ({
    prefetch,
    href,
    children,
  }: {
    prefetch?: unknown;
    href: string;
    children: React.ReactNode;
  }) => {
    prefetchOf.push(prefetch);
    return <a href={href}>{children}</a>;
  },
}));

describe("the links of the site", () => {
  it("never prefetch other pages inside the preview, so a refresh after a save does not fetch them again", () => {
    prefetchOf.length = 0;
    render(
      <PreviewLinks>
        <NextLink href="/features">Features</NextLink>
        <NextLink href="/blog" prefetch>
          Blog
        </NextLink>
      </PreviewLinks>
    );

    expect(prefetchOf).toEqual([false, false]);
  });

  it("prefetch as they are told to outside the preview", () => {
    prefetchOf.length = 0;
    render(
      <>
        <NextLink href="/features">Features</NextLink>
        <NextLink href="/blog" prefetch>
          Blog
        </NextLink>
      </>
    );

    expect(prefetchOf).toEqual([undefined, true]);
  });
});
