import type { CollectionConfig } from "payload";

export const SiteClients: CollectionConfig<"site-clients"> = {
  admin: {
    defaultColumns: ["name", "updatedAt"],
    group: "Settings",
    useAsTitle: "name",
  },
  auth: { disableLocalStrategy: true, useAPIKey: true },
  fields: [
    {
      admin: {
        description: {
          en: "Which deployment of the site reads with this key, for example production.",
          es: "Qué despliegue del sitio lee con esta clave, por ejemplo producción.",
        },
      },
      label: {
        en: "Name",
        es: "Nombre",
      },
      name: "name",
      required: true,
      type: "text",
      unique: true,
    },
  ],
  labels: {
    plural: { en: "Site clients", es: "Clientes del sitio" },
    singular: { en: "Site client", es: "Cliente del sitio" },
  },
  slug: "site-clients",
};
