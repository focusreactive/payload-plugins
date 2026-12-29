// The content of the test site. Each collection has one kind of access rule, so a test names the
// rule it is about. Two roles: an admin without limits and an editor with them.
import { tmpdir } from "node:os";
import {
  type CollectionConfig,
  type Field,
  type GlobalConfig,
  type PayloadRequest,
  APIError,
} from "payload";
import { BlocksFeature, LinkFeature, lexicalEditor } from "@payloadcms/richtext-lexical";

type RuleArgs = { req: PayloadRequest };

const roleOf = ({ req }: RuleArgs): unknown => (req.user as { role?: unknown } | null)?.role;

export const isAdmin = (args: RuleArgs): boolean => roleOf(args) === "admin";
const teamOf = ({ req }: RuleArgs): unknown => (req.user as { team?: unknown } | null)?.team;
const tenantOf = (req: PayloadRequest) =>
  /tenant=(\w+)/u.exec(req.headers.get("cookie") ?? "")?.[1] ?? "none";
const anyone = () => true;
const nobody = () => false;

const versions = { drafts: true } as const;

type FieldRules = Partial<
  Record<"read" | "create" | "update", (args: never) => boolean | Promise<boolean>>
>;

const text = (name: string, access?: FieldRules, more: object = {}): Field =>
  ({ name, type: "text", ...(access ? { access } : {}), ...more }) as Field;

const body: Field = {
  name: "body",
  type: "richText",
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [
      ...defaultFeatures.filter(({ key }) => key !== "link"),
      LinkFeature({
        fields: ({ defaultFields }) => [...defaultFields, text("campaign", { read: isAdmin })],
      }),
      BlocksFeature({
        blocks: [
          {
            slug: "note",
            fields: [
              text("words"),
              text("margin", { read: isAdmin }),
              text("sealed", { read: isAdmin, update: isAdmin }),
            ],
          },
        ],
      }),
    ],
  }),
};

export const Users: CollectionConfig = {
  slug: "users",
  auth: true,
  access: {
    read: ({ req, id }) => isAdmin({ req }) || (!!req.user && req.user.id === id),
    update: ({ req, id }) => isAdmin({ req }) || (!!req.user && req.user.id === id),
    create: isAdmin,
  },
  fields: [
    text("name"),
    text("role", { update: isAdmin }),
    text("team"),
    {
      name: "twoFactor",
      type: "group",
      fields: [
        // Encrypted in the database, as a site keeps a secret.
        text("seed", undefined, {
          hooks: {
            beforeChange: [
              ({ req, value }: { req: PayloadRequest; value?: string }) =>
                value ? req.payload.encrypt(value) : value,
            ],
            afterRead: [
              ({ req, value }: { req: PayloadRequest; value?: string }) =>
                value ? req.payload.decrypt(value) : value,
            ],
          },
        }),
        text("backupCodes", undefined, { hidden: true }),
      ],
    },
  ],
};

/** A rule that passes its request on to a query, as the Payload docs show it. */
const byQuery = async ({ req }: { req: PayloadRequest }) => {
  if (!req.user) return false;
  const { docs } = await req.payload.find({
    collection: "users",
    where: { id: { equals: req.user.id } },
    overrideAccess: true,
    req,
  });

  return (docs[0] as { role?: string } | undefined)?.role === "admin";
};

export const collections: CollectionConfig[] = [
  {
    slug: "minutes",
    versions,
    access: { read: anyone, create: anyone, update: anyone },
    fields: [
      text("title"),
      // Closed by the document, so only a write can tell.
      text(
        "savedBy",
        { update: ({ doc }: { doc?: { title?: string } }) => !doc?.title },
        { hooks: { beforeChange: [() => `site ${Date.now()}`] } }
      ),
    ],
  },
  {
    slug: "reports",
    versions,
    access: { read: anyone, create: anyone, update: anyone },
    fields: [
      text("title"),
      text(
        "editedBy",
        { create: nobody, update: nobody },
        {
          hooks: {
            beforeChange: [
              ({ req }: { req: PayloadRequest }) =>
                `${(req.user as { email?: string } | null)?.email} ${Date.now()}`,
            ],
          },
        }
      ),
      { name: "mood", type: "select", options: ["calm", "loud"] },
      {
        name: "rows",
        type: "array",
        fields: [
          text("label"),
          text("code", { update: isAdmin }),
          text("origin", { create: nobody, update: nobody }),
        ],
      },
    ],
  },
  {
    slug: "ledgers",
    versions,
    access: { read: byQuery, create: byQuery, update: byQuery },
    fields: [text("title"), text("note", { read: byQuery })],
  },
  {
    slug: "notices",
    versions,
    access: { read: anyone, create: anyone, update: byQuery },
    fields: [text("title"), text("note", { read: byQuery })],
  },
  {
    slug: "posts",
    versions,
    access: { read: anyone, create: isAdmin, update: isAdmin },
    fields: [text("title")],
  },
  { slug: "secrets", versions, access: { read: isAdmin }, fields: [text("title")] },
  {
    slug: "team-notes",
    versions,
    access: {
      read: (args) => isAdmin(args) || { team: { equals: teamOf(args) } },
      update: (args) => isAdmin(args) || { team: { equals: teamOf(args) } },
    },
    fields: [
      text("title"),
      text("team"),
      { name: "link", type: "relationship", relationTo: "secrets" },
      text("linkTitle", undefined, { virtual: "link.title" }),
    ],
  },
  {
    slug: "pages",
    versions,
    fields: [
      text("title"),
      {
        name: "meta",
        type: "group",
        fields: [
          text("description"),
          {
            name: "contacts",
            type: "array",
            access: { read: isAdmin },
            fields: [text("person")],
          },
        ],
      },
      {
        type: "tabs",
        tabs: [
          {
            name: "seo",
            fields: [
              text("heading"),
              {
                name: "partners",
                type: "array",
                access: { read: isAdmin },
                fields: [text("person")],
              },
            ],
          },
        ],
      },
      {
        name: "layout",
        type: "blocks",
        blocks: [
          {
            slug: "card",
            fields: [
              text("label"),
              text("cost", { read: isAdmin }),
              { name: "tone", type: "select", options: ["calm", "loud"] },
              {
                name: "pricing",
                type: "group",
                access: { update: isAdmin },
                fields: [text("shown"), text("margin", { read: isAdmin })],
              },
              {
                name: "people",
                type: "array",
                access: { read: isAdmin },
                fields: [text("person")],
              },
              body,
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "products",
    versions,
    access: { read: anyone, create: anyone, update: anyone },
    hooks: {
      beforeChange: [
        ({ req, data, originalDoc }) => {
          if (!isAdmin({ req }) && (data.price ?? null) !== (originalDoc?.price ?? null))
            throw new APIError("Only an admin changes the price.", 403);

          return data;
        },
      ],
    },
    fields: [
      text("title"),
      { name: "price", type: "number" },
      text("rating", { create: isAdmin, update: isAdmin }),
      { ...text("flags", { read: isAdmin }), hasMany: true } as Field,
      text("risk", { read: isAdmin }, { required: true, defaultValue: "risk not checked" }),
      text(
        "author",
        { create: nobody, update: nobody },
        {
          hooks: {
            beforeChange: [
              ({
                req,
                value,
                operation,
              }: {
                req: PayloadRequest;
                value: unknown;
                operation: string;
              }) =>
                operation === "create" ? (req.user as { email?: string } | null)?.email : value,
            ],
          },
        }
      ),
      {
        name: "limits",
        type: "group",
        fields: [{ name: "rules", type: "json" }, text("secret", { read: isAdmin })],
      },
      text("tier", { create: isAdmin }, { required: true, defaultValue: "basic" }),
      {
        name: "rows",
        type: "array",
        fields: [text("label"), text("cost", { read: isAdmin }), text("code", { update: isAdmin })],
      },
      body,
    ],
  },
  {
    slug: "media",
    access: { read: anyone },
    upload: { staticDir: `${tmpdir()}/content-agent-tests` },
    fields: [text("alt")],
  },
  {
    slug: "own-notes",
    versions,
    access: {
      read: anyone,
      update: async ({ req, id }) => {
        if (isAdmin({ req })) return true;
        if (typeof id !== "number") return false;
        const note = await req.payload.findByID({ collection: "own-notes", id, draft: true });

        return (note as { owner?: unknown }).owner === req.user?.id;
      },
    },
    fields: [text("title"), { name: "owner", type: "number" }],
  },
  {
    // The editor reads all of it and may change only `meta`.
    slug: "articles",
    versions,
    access: { read: anyone, create: anyone, update: anyone },
    fields: [
      text("title"),
      { name: "meta", type: "group", fields: [text("description")] },
      text("canonical", { create: isAdmin, update: isAdmin }),
      { ...body, name: "content", access: { create: isAdmin, update: isAdmin } } as Field,
      {
        name: "layout",
        type: "blocks",
        access: { create: isAdmin, update: isAdmin },
        blocks: [{ slug: "banner", fields: [text("words")] }],
      },
      { name: "data", type: "json" },
    ],
  },
  {
    slug: "dossiers",
    versions,
    access: { read: anyone, create: anyone, update: anyone },
    fields: [
      text("title"),
      { ...body, name: "story", localized: true } as Field,
      {
        name: "layout",
        type: "blocks",
        blocks: [{ slug: "banner", fields: [text("words")] }],
      },
      {
        name: "seo",
        type: "group",
        fields: [
          text("heading"),
          { name: "deep", type: "group", fields: [text("flag", { update: isAdmin })] },
        ],
      },
      {
        name: "rows",
        type: "array",
        fields: [
          text("label"),
          { name: "meta", type: "group", fields: [text("sku", { update: isAdmin })] },
          { name: "parts", type: "array", fields: [text("price", { update: isAdmin })] },
        ],
      },
    ],
  },
  {
    slug: "tasks",
    versions,
    access: {
      read: anyone,
      update: ({ req }) => isAdmin({ req }) || { assignee: { equals: req.user?.id } },
    },
    fields: [text("title"), { name: "assignee", type: "number" }],
  },
  {
    slug: "translations",
    versions,
    access: { read: anyone, update: (args) => isAdmin(args) || args.req.locale === "es" },
    fields: [text("title", undefined, { localized: true })],
  },
  {
    slug: "tenant-docs",
    versions,
    access: {
      read: ({ req }) => isAdmin({ req }) || { tenant: { equals: tenantOf(req) } },
      update: ({ req }) => isAdmin({ req }) || { tenant: { equals: tenantOf(req) } },
    },
    fields: [text("title"), text("tenant")],
  },
  {
    slug: "kiosk",
    versions,
    access: { read: (args) => isAdmin(args) || args.req.payloadAPI === "local" },
    fields: [text("title")],
  },
  {
    slug: "_cellar",
    versions,
    access: { read: isAdmin, update: isAdmin },
    fields: [text("title")],
  },
  {
    slug: "forms",
    versions,
    access: { read: anyone, update: nobody },
    fields: [text("title")],
  },
];

export const globals: GlobalConfig[] = [
  {
    slug: "site",
    versions,
    access: { read: anyone, update: anyone },
    fields: [
      text("name"),
      {
        name: "footer",
        type: "group",
        fields: [
          text("line"),
          {
            name: "contacts",
            type: "array",
            access: { read: isAdmin },
            fields: [text("person")],
          },
        ],
      },
      body,
    ],
  },
  {
    slug: "billing",
    versions,
    access: { read: anyone, update: isAdmin },
    fields: [text("plan")],
  },
  { slug: "vault", versions, access: { read: isAdmin }, fields: [text("code")] },
];

/** A rich text value with one paragraph and one image. */
export const imageBody = (words: string, image: unknown) => ({
  root: {
    type: "root",
    version: 1,
    direction: null,
    format: "",
    indent: 0,
    children: [
      {
        type: "paragraph",
        version: 1,
        direction: null,
        format: "",
        indent: 0,
        textFormat: 0,
        children: [
          {
            type: "text",
            version: 1,
            text: words,
            format: 0,
            detail: 0,
            mode: "normal",
            style: "",
          },
        ],
      },
      {
        type: "upload",
        version: 3,
        format: "",
        id: "65a1b2c3d4e5f60718293a4d",
        relationTo: "media",
        value: image,
        fields: null,
      },
    ],
  },
});

/** A rich text value with one paragraph with a link, and one block. */
export const richBody = (
  words: string,
  { campaign, ...hidden }: { margin?: string; sealed?: string; campaign?: string } = {}
) => ({
  root: {
    type: "root",
    version: 1,
    direction: null,
    format: "",
    indent: 0,
    children: [
      {
        type: "block",
        version: 2,
        format: "",
        fields: {
          id: "65a1b2c3d4e5f60718293a4b",
          blockType: "note",
          blockName: "",
          words,
          ...hidden,
        },
      },
      ...(campaign
        ? [
            {
              type: "paragraph",
              version: 1,
              direction: null,
              format: "",
              indent: 0,
              textFormat: 0,
              children: [
                {
                  type: "link",
                  id: "65a1b2c3d4e5f60718293a4c",
                  version: 3,
                  direction: null,
                  format: "",
                  indent: 0,
                  fields: {
                    linkType: "custom",
                    url: "https://example.com",
                    newTab: false,
                    campaign,
                  },
                  children: [
                    {
                      type: "text",
                      version: 1,
                      text: "link",
                      format: 0,
                      detail: 0,
                      mode: "normal",
                      style: "",
                    },
                  ],
                },
              ],
            },
          ]
        : []),
    ],
  },
});
