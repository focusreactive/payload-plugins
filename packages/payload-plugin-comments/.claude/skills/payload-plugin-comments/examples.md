# Examples

## Full Example

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, nobody } from "@focus-reactive/payload-plugin-guard";

const hasRole = (...roles: string[]) =>
  gate(({ req }) =>
    req.user?.collection === "users" ? (req.user.roles ?? []).some((role) => roles.includes(role)) : false
  );

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
    comments: { create: nobody, read: nobody, update: nobody, delete: nobody },
    "comment-reads": { create: nobody, read: nobody, update: nobody, delete: nobody },
  },
  globals: {
    // ...your globals
  },
  jobs: { run: hasRole("admin"), queue: hasRole("admin"), cancel: hasRole("admin") },
  plugins: {
    "comments-plugin": {
      view: hasRole("admin", "editor", "reviewer"),
      comment: hasRole("admin", "editor", "reviewer"),
      resolve: hasRole("admin", "editor"),
      moderate: hasRole("admin"),
    },
  },
});
```

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { commentsPlugin } from "@focus-reactive/payload-plugin-comments";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      commentsPlugin({
        collections: [
          { slug: "pages", titleField: "title" },
          { slug: "products", titleField: "name" },
        ],
        globals: ["settings"],
        usernameFieldPath: "name",
        access: accessPolicy.plugins["comments-plugin"],
        overrides: {
          fields: [{ name: "priority", type: "select", options: ["low", "medium", "high"] }],
        },
        translations: {
          fr: { label: "Commentaires", add: "Ajouter un commentaire", resolve: "Résoudre" },
        },
      }),
    ],
  })
);
```

---

## Nested Username Field

```ts
// The admin user collection has: { profile: { displayName: string } }
commentsPlugin({
  collections: [{ slug: "pages", titleField: "title" }],
  usernameFieldPath: "profile.displayName",
  access: accessPolicy.plugins["comments-plugin"],
});
```

---

## Multi-tenant Setup

```ts
import { multiTenantPlugin } from "@payloadcms/plugin-multi-tenant";
import { commentsPlugin } from "@focus-reactive/payload-plugin-comments";

const isSuperAdmin = (user) => user?.roles?.includes("super-admin") ?? false;

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      multiTenantPlugin({
        collections: { pages: {}, posts: {} },
        userHasAccessToAllTenants: isSuperAdmin,
      }),
      commentsPlugin({
        collections: [
          { slug: "pages", titleField: "title" },
          { slug: "posts", titleField: "title" },
        ],
        access: accessPolicy.plugins["comments-plugin"],
        tenant: {
          enabled: true,
          collectionSlug: "tenants",
          documentTenantField: "tenant",
          userHasAccessToAllTenants: isSuperAdmin,
        },
      }),
    ],
  })
);
```
