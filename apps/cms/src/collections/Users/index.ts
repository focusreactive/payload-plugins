import type { CollectionConfig, FieldHook } from "payload";

import { ADMIN_GROUPS } from "@/lib/config/adminGroups";
import type { User } from "@/payload-types";

// The create-first-user form is the only anonymous request that can create an account.
const firstAccountIsAdmin: FieldHook<User, User["role"] | undefined> = ({
  operation,
  req,
  value,
}) => (operation === "create" && !req.user && req.payloadAPI !== "local" ? "admin" : value);

export const Users: CollectionConfig<"users"> = {
  admin: {
    defaultColumns: ["name", "email", "role", "updatedAt"],
    group: ADMIN_GROUPS.teamAndAccess,
    pagination: {
      limits: [20, 50, 100],
    },
    useAsTitle: "email",
  },
  auth: true,
  fields: [
    {
      defaultValue: "",
      label: {
        en: "Name",
        es: "Nombre",
      },
      name: "name",
      required: true,
      type: "text",
    },
    {
      admin: {
        position: "sidebar",
      },
      defaultValue: "editor",
      hooks: { beforeChange: [firstAccountIsAdmin] },
      label: {
        en: "Role",
        es: "Rol",
      },
      name: "role",
      options: [
        {
          label: {
            en: "Admin",
            es: "Admin",
          },
          value: "admin",
        },
        {
          label: {
            en: "Author",
            es: "Autor",
          },
          value: "author",
        },
        {
          label: {
            en: "Editor",
            es: "Editor",
          },
          value: "editor",
        },
        {
          label: {
            en: "User",
            es: "Usuario",
          },
          value: "user",
        },
      ],
      required: true,
      saveToJWT: true,
      type: "select",
    },
    {
      admin: { hidden: true },
      index: true,
      name: "ssoSubject",
      type: "text",
      unique: true,
    },
  ],
  labels: {
    plural: {
      en: "Users",
      es: "Usuarios",
    },
    singular: {
      en: "User",
      es: "Usuario",
    },
  },
  slug: "users",
};
