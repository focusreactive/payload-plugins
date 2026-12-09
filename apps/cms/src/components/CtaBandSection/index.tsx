import { TrackLeadAction } from "@focus-reactive/payload-plugin-analytics/client";
import { CtaBand } from "@/components/ctaBand";
import { ButtonSize } from "@/components/button/types";

import { CMSLink } from "@/components/shared/CMSLink";
import type { SectionHeadingContent } from "@/components/SectionHeading";
import type { LinkFieldValue } from "@/lib/adapters/prepareLinkProps";

export interface CtaBandSectionAction {
  id?: string | null;
  link: LinkFieldValue;
  rowAttrs?: Record<string, string>;
}

interface CtaBandSectionProps {
  heading?: SectionHeadingContent | null;
  actions?: CtaBandSectionAction[] | null;
}

export function CtaBandSection({ heading, actions }: CtaBandSectionProps) {
  return (
    <CtaBand
      heading={heading}
      actions={(actions ?? []).map((action) => {
        const key = action.id ?? action.link.label;
        const tracked = (
          <TrackLeadAction key={key} on="click" type="cta_click">
            <CMSLink link={action.link} size={ButtonSize.Large} />
          </TrackLeadAction>
        );
        return action.rowAttrs ? (
          <div key={key} {...action.rowAttrs}>
            {tracked}
          </div>
        ) : (
          tracked
        );
      })}
    />
  );
}
