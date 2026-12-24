import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Post } from "@/payload-types";

const editor = vi.hoisted(() => ({ isSignedIn: false }));

vi.mock("@/dal", () => ({ isEditingTheDraft: async () => editor.isSignedIn }));
vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: true }) }));
vi.mock("@/dal/getRelatedPosts", () => ({ getRelatedPosts: async () => [] }));
vi.mock("@/components/PostHero", () => ({ PostHero: () => null }));
vi.mock("@/components/shared", () => ({ RichText: () => null }));
vi.mock("@/components/shared/Link", () => ({ Link: () => null }));

const { PostContent } =
  await import("@/app/(frontend)/[locale]/blog/[slug]/_components/PostContent");

const POST = {
  blocks: [
    { _hidden: true, blockType: "content", id: "kept-back" },
    { blockType: "unknownBlock", id: "shown" },
  ],
  id: 4,
} as unknown as Post;

const rendered = async () =>
  renderToStaticMarkup((await PostContent({ locale: "en", post: POST })) as React.ReactElement);

describe("a hidden section of a post in draft mode", () => {
  beforeEach(() => {
    editor.isSignedIn = false;
  });

  it("is shown as a placeholder to a signed-in editor", async () => {
    editor.isSignedIn = true;

    expect(await rendered()).toContain("Hidden section");
  });

  it("is not shown to someone who opened the preview without signing in, whose sections keep their rows for a frame of the admin", async () => {
    const shown = await rendered();

    expect(shown).not.toContain("Hidden section");
    expect(shown).not.toContain("min-h-40");
    expect(shown).toContain('data-ve-rows="blocks"');
  });
});
