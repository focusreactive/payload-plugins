import { ButtonSize } from "@/components/button";
import { ContentSection } from "./ui";

import { Media } from "@/components/media";
import { CMSLink, RichText, SectionContainer } from "@/components/shared";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { fieldOfRow, rowAttrsOf } from "@/lib/visualEditing/editedRows";
import type { ContentBlock as ContentBlockProps } from "@/payload-types";

export const ContentBlockComponent: React.FC<WithEditedRows<ContentBlockProps>> = ({
  heading,
  layout,
  content,
  image,
  actions,
  section,
  id,
  editedRows,
}) => {
  const resolvedImage = typeof image !== "number" ? image : null;
  const emptyImageField = fieldOfRow(editedRows, "image", "image");
  const media =
    resolvedImage || emptyImageField
      ? prepareMediaProps({ image: resolvedImage }, emptyImageField)
      : null;

  return (
    <SectionContainer sectionData={{ ...section, id }}>
      <ContentSection
        layout={layout}
        heading={heading}
        image={
          media ? (
            <Media
              {...media.data}
              className="absolute inset-0"
              imageProps={{ ...media.imageProps, className: "object-cover", fill: true }}
              visualEditing={media.visualEditing}
            />
          ) : null
        }
        body={content ? <RichText content={content} variant="content" /> : null}
        actions={
          actions?.length
            ? actions.map((action) => {
                const key = action.id ?? action.link.label;
                const rowAttrs = rowAttrsOf(editedRows, "actions", action.id);
                const link = <CMSLink key={key} link={action.link} size={ButtonSize.Large} />;
                return rowAttrs ? (
                  <div key={key} {...rowAttrs}>
                    {link}
                  </div>
                ) : (
                  link
                );
              })
            : null
        }
      />
    </SectionContainer>
  );
};
