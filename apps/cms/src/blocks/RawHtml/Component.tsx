import { SectionContainer } from "@/components/shared";
import type { RawHtmlBlock as RawHtmlBlockProps } from "@/payload-types";

export const RawHtmlBlockComponent: React.FC<RawHtmlBlockProps> = ({ html, section, id }) => (
  <SectionContainer sectionData={{ ...section, id }}>
    {/* security-allow raw-html: only admins may write this field (access.policy.ts), and embeds need script */}
    <div dangerouslySetInnerHTML={{ __html: html ?? "" }} />
  </SectionContainer>
);
