import { withFieldTranslation } from "@focus-reactive/payload-plugin-translator";
import type { Field, GlobalConfig } from "payload";

const navLinkFields: Field[] = [
  { localized: true, name: "label", required: true, type: "text" },
  { name: "link", required: true, type: "text" },
];

const navItemFields: Field[] = [
  withFieldTranslation({ localized: true, name: "label", required: true, type: "text" }),
  { name: "link", required: true, type: "text" },
];

export const Header: GlobalConfig = {
  fields: [
    { name: "logo", relationTo: "media", type: "upload" },
    {
      fields: [
        ...navItemFields,
        {
          fields: navLinkFields,
          labels: { plural: "Children", singular: "Child" },
          name: "children",
          type: "array",
        },
      ],
      labels: { plural: "Navigation items", singular: "Navigation item" },
      localized: true,
      name: "nav",
      type: "array",
    },
    {
      fields: [
        { localized: true, name: "label", type: "text" },
        { name: "link", type: "text" },
      ],
      label: "Call to action",
      name: "cta",
      type: "group",
    },
    withFieldTranslation({ localized: true, name: "announcement", type: "text" }),
  ],
  label: "Header",
  slug: "header",
};
