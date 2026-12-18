import type { Media, Page } from "@/payload-types";

import { filterHiddenBlocks } from "../lib/section-visibility/filterHiddenBlocks";
import { ContentSection } from "./blocks/ContentSection";
import { HeroSection } from "./blocks/HeroSection";

interface Props {
  blocks: NonNullable<Page["sections"]>;
}

const populated = (image: number | Media | null | undefined) =>
  typeof image === "object" ? image : null;

export function RenderBlocks({ blocks }: Props) {
  const visibleBlocks = filterHiddenBlocks(blocks);

  return (
    <>
      {visibleBlocks.map((block, i) => {
        if (block.blockType === "hero") {
          return (
            <HeroSection
              cta={block.cta}
              description={block.description ?? undefined}
              image={populated(block.image)}
              key={i}
              title={block.title}
            />
          );
        }
        if (block.blockType === "content") {
          return <ContentSection content={block.content} image={populated(block.image)} key={i} />;
        }
        return null;
      })}
    </>
  );
}
