import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { analyticsPlugin } from "@focus-reactive/payload-plugin-analytics";
import { auditLogPlugin } from "@focus-reactive/payload-plugin-audit-log";
import { commentsPlugin } from "@focus-reactive/payload-plugin-comments";
import { presetsPlugin } from "@focus-reactive/payload-plugin-presets";
import { schedulePublicationPlugin } from "@focus-reactive/payload-plugin-scheduling";
import { seoPlugin as seoAnalysisPlugin } from "@focus-reactive/payload-plugin-seo";
import { stackedEditing } from "@focus-reactive/payload-plugin-stacked-editing";
import {
  translatorPlugin,
  documentTranslation,
  translateDocumentControl,
  bulkTranslationDashboard,
  createSyncRunner,
  createTranslationProvider,
  askOpenAI,
  type AskModel,
} from "@focus-reactive/payload-plugin-translator";
import { visualEditingPlugin } from "@focus-reactive/payload-plugin-visual-editing";
import { workflowsPlugin } from "@focus-reactive/payload-plugin-workflows";
import { contentAgentPlugin } from "@focus-reactive/payload-plugin-content-agent";
import { nestedDocsPlugin } from "@payloadcms/plugin-nested-docs";
import { redirectsPlugin } from "@payloadcms/plugin-redirects";
import { vercelBlobStorage } from "@payloadcms/storage-vercel-blob";

import type { Field, PayloadRequest, Plugin } from "payload";

import { Authors } from "@/collections/Authors";
import { Categories } from "@/collections/Categories";
import { Footer } from "@/collections/Footer/config";
import { GlobalBlock } from "@/collections/GlobalBlock/config";
import { Header } from "@/collections/Header/config";
import { Page as PageCollection } from "@/collections/Page/Page";
import serverExtractPageContent from "@/collections/Page/serverExtractPageContent";
import { Posts } from "@/collections/Posts";
import serverExtractPostContent from "@/collections/Posts/serverExtractPostContent";
import { Testimonials } from "@/collections/Testimonials";
import { SITE_ICON_PATH } from "@/lib/constants/siteIcon";
import { ADMIN_GROUPS } from "@/lib/config/adminGroups";
import { HIDDEN_FIELD_NAME } from "@/lib/fields/section/constants";
import { CUSTOM_PAGES_CONFIG } from "@/lib/config/customPages";
import { resolveDocUrl } from "@/lib/contentExtraction/links";
import { getMediaStoragePrefix } from "@/lib/storage/mediaStoragePrefix";
import { I18N_CONFIG } from "@/lib/config/i18n";
import { abAdapter } from "@/lib/plugins/ab/abAdapter";
import { buildVariantData } from "@/lib/plugins/ab/buildVariantData";
import { editorialReview } from "@/lib/plugins/workflows/editorialReview";
import { getServerSideURL } from "@/lib/utils/getURL";
import { shouldIncludeLocalePrefix } from "@/lib/utils/localePrefix";
import { validateRedirectPath } from "@/lib/utils/redirectUrl";
import { isDev } from "@/lib/utils/isDev";
import { buildUrl } from "@/lib/utils/path/buildUrl";
import { normalizeRedirectFields } from "@/lib/hooks/normalizeRedirectFields";
import { revalidateRedirects } from "@/lib/hooks/revalidateRedirects";
import type { Page } from "@/payload-types";

import {
  accessPolicy,
  canUseContentAgent,
  documentTranslationAccess,
  translatorAccess,
} from "@/access.policy";

import { mcpPluginConfig } from "./mcp";
import { orderNavGroups } from "./orderNavGroups";

const withBlockNameCell = (field: Field): Field => {
  if (field.type !== "blocks" || field.name !== "presetBlock") return field;

  return {
    ...field,
    admin: {
      ...field.admin,
      components: {
        ...field.admin?.components,
        Cell: "/components/admin/BlockNameCell#BlockNameCell",
      },
    },
    label: {
      en: "Section",
      es: "Sección",
    },
  };
};

const resolveAnalyticsPagePath = async (ref: string, req: PayloadRequest): Promise<string> => {
  const { defaultLocale } = I18N_CONFIG;

  if (ref === "__home") return "/";
  if (ref === "__blog-index") return CUSTOM_PAGES_CONFIG.blog.resolver(defaultLocale);
  if (ref === "__search") return CUSTOM_PAGES_CONFIG.search.resolver(defaultLocale);

  const idx = ref.indexOf(":");
  if (idx <= 0) return "";

  const collection = ref.slice(0, idx);
  const id = ref.slice(idx + 1);

  if (collection === "page") {
    const doc = await req.payload
      .findByID({ collection: "page", id, depth: 0, overrideAccess: false, req })
      .catch(() => null);

    return (
      buildUrl({
        collection: "page",
        breadcrumbs: doc?.breadcrumbs,
        absolute: false,
        locale: defaultLocale,
      }) || "/"
    );
  }

  if (collection === "posts") {
    const doc = await req.payload
      .findByID({ collection: "posts", id, depth: 0, overrideAccess: false, req })
      .catch(() => null);

    return buildUrl({
      collection: "posts",
      slug: doc?.slug,
      absolute: false,
      locale: defaultLocale,
    });
  }

  return "";
};

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

let translationAsk: Promise<AskModel> | undefined;

/**
 * The SDK's own default is ten minutes, which would hold a live editor request that long.
 */
const OPENAI_TIMEOUT_MS = 60_000;

const buildTranslationAsk = async (): Promise<AskModel> => {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: OPENAI_TIMEOUT_MS });

  return askOpenAI({ client, params: { model: "gpt-4o-mini" } });
};

/**
 * Loaded on the first translation, not at config load: the `openai` constructor throws without
 * OPENAI_API_KEY, which `apps/cms/README.md` documents as optional, and evaluating the module
 * costs ~55ms / ~7MB (openai@4.104.0, measured 2026-11).
 */
const askTranslationModel: AskModel = async (request) => {
  translationAsk ??= buildTranslationAsk();

  let ask: AskModel;
  try {
    ask = await translationAsk;
  } catch (cause) {
    translationAsk = undefined;
    throw cause;
  }

  return await ask(request);
};

const isPreview = process.env.VERCEL_ENV === "preview";

const runAfter = (earlier: Plugin, plugin: Plugin): Plugin =>
  Object.assign(plugin, { order: (earlier.order ?? 0) + 1 });

export const plugins: Plugin[] = [
  vercelBlobStorage({
    alwaysInsertFields: true,
    cacheControlMaxAge: ONE_YEAR_IN_SECONDS,
    clientUploads: true,
    collections: {
      // Direct Blob URLs. Media `read` is public (`anyone`); do not enable this if read is restricted.
      media: { disablePayloadAccessControl: true, prefix: getMediaStoragePrefix() },
    },
    token: process.env.BLOB_READ_WRITE_TOKEN || "",
  }),
  redirectsPlugin({
    collections: ["page", "posts"],
    overrides: {
      admin: {
        defaultColumns: ["from", "type", "isActive", "updatedAt"],
        group: ADMIN_GROUPS.site,
      },
      // @ts-expect-error - `.map()` over the `Field` union returns spread object literals that TS
      // will not re-narrow to `Field`, so the callback's return type is not assignable to
      // `FieldsOverride`'s `Field[]`.
      fields: ({ defaultFields }) => {
        const customFields: Field[] = [
          {
            admin: {
              description: {
                en: "Turn off to pause this redirect without deleting it.",
                es: "Desactívalo para pausar la redirección sin borrarla.",
              },
            },
            defaultValue: true,
            label: {
              en: "Active",
              es: "Activo",
            },
            localized: true,
            name: "isActive",
            required: true,
            type: "checkbox",
          },
        ];

        return defaultFields.concat(customFields).map((field) => {
          if ("name" in field && field.name === "from") {
            return {
              ...field,
              admin: {
                description: {
                  en: "The old address, e.g. /old-page. Letters, numbers and / - _ . ~ only, no spaces.",
                  es: "La dirección antigua, p. ej. /pagina-antigua. Solo letras, números y / - _ . ~, sin espacios.",
                },
              },
              unique: false,
              validate: validateRedirectPath,
            };
          }

          if ("type" in field && field.type === "select") {
            return {
              ...field,
              localized: true,
            };
          }

          if (
            "name" in field &&
            field.name === "to" &&
            "fields" in field &&
            Array.isArray(field.fields)
          ) {
            return {
              ...field,
              fields: field.fields.map((sub: Field) =>
                "name" in sub && sub.name === "url"
                  ? {
                      ...sub,
                      localized: true,
                      validate: (v: unknown) =>
                        validateRedirectPath(v as string, { allowUrl: true }),
                    }
                  : {
                      ...sub,
                      localized: true,
                    }
              ),
              localized: true,
            };
          }
          return field;
        });
      },
      hooks: {
        afterChange: [revalidateRedirects],
        beforeChange: [normalizeRedirectFields],
      },
    },
    redirectTypeFieldOverride: {
      admin: {
        description: {
          en: "307 = temporary (the old address comes back later), 308 = permanent (best for SEO when a page has moved for good).",
          es: "307 = temporal (la dirección antigua volverá), 308 = permanente (lo mejor para SEO si la página se ha movido definitivamente).",
        },
      },
      defaultValue: "307",
      label: {
        en: "Redirect type",
        es: "Tipo de redirección",
      },
      required: true,
    },
    redirectTypes: ["307", "308"],
  }),
  seoAnalysisPlugin({
    collections: [
      {
        slug: "page",
        fields: {
          seoTitle: "meta.title",
          metaDescription: "meta.description",
          slug: "slug",
        },
        extractContentPath: "@/collections/Page/extractPageContent#default",
        serverExtractContent: serverExtractPageContent,
        resolveUrl: resolveDocUrl("page"),
      },
      {
        slug: "posts",
        fields: {
          seoTitle: "meta.title",
          metaDescription: "meta.description",
          slug: "slug",
        },
        extractContentPath: "@/collections/Posts/extractPostContent#default",
        serverExtractContent: serverExtractPostContent,
        resolveUrl: resolveDocUrl("posts"),
      },
    ],
    site: {
      baseUrl: getServerSideURL(),
      faviconUrl: SITE_ICON_PATH,
    },
    supportedLocales: I18N_CONFIG.locales.map((locale) => locale.code),
    generation: { apiKey: process.env.OPENAI_API_KEY },
    access: accessPolicy.plugins.seo,
  }),

  nestedDocsPlugin({
    collections: ["page"],
    generateLabel: (_, doc: unknown) => (doc as Page).title,
    generateURL: (docs) => docs.reduce((url, doc) => `${url}/${doc.slug}`, ""),
  }),

  // Every collection and global registered so far (app collections, redirects, SEO keyphrases,
  // site-settings). Must stay before presetsPlugin, which wraps the block labels this sets.
  stackedEditing(),

  presetsPlugin({
    labels: {
      plural: { en: "Section templates", es: "Plantillas de sección" },
      singular: { en: "Section template", es: "Plantilla de sección" },
    },
    access: accessPolicy.plugins["presets-plugin"],
    overrides: {
      admin: {
        defaultColumns: ["name", "preview", "presetBlock", "updatedAt"],
        group: ADMIN_GROUPS.visualSections,
      },
      fields: (defaultFields: Field[]) => defaultFields.map(withBlockNameCell),
    },
    packageName: "@focus-reactive/payload-plugin-presets",
    pageTemplates: {
      collections: ["page"],
      labels: {
        plural: { en: "Page templates", es: "Plantillas de página" },
        singular: { en: "Page template", es: "Plantilla de página" },
      },
      overrides: { admin: { group: ADMIN_GROUPS.visualSections } },
    },
  }),

  // `presets` only exists once presetsPlugin has run, so it gets its own pass. The plugin is
  // idempotent: labels and `initCollapsed` already set by the first pass are kept.
  stackedEditing({ collections: ["presets"], globals: [] }),

  commentsPlugin({
    collections: [
      { slug: "page", titleField: "title" },
      { slug: "posts", titleField: "title" },
      { slug: "categories", titleField: "title" },
      { slug: "authors", titleField: "name" },
      { slug: "testimonials", titleField: "author" },
      { slug: "header", titleField: "name" },
      { slug: "footer", titleField: "name" },
      { slug: "globalBlock", titleField: "title" },
    ],

    translations: {
      es: {
        add: "Añadir comentario",
        cancel: "Cancelar",
        close: "Cerrar",
        comment: "Comentario",
        delete: "Eliminar",
        deletedUser: "Usuario eliminado",
        failedToAdd: "Error al añadir el comentario",
        failedToDelete: "Error al eliminar el comentario",
        failedToPost: "Error al publicar el comentario",
        failedToUpdate: "Error al actualizar el comentario",
        general: "General",
        label: "Comentarios",
        loadingComments: "Cargando comentarios...",
        noMentionMatches: "Sin coincidencias",
        openCommentsAria: "Abrir comentarios",
        openComments_one: "{{count}} comentario abierto",
        openComments_other: "{{count}} comentarios abiertos",
        posting: "Publicando…",
        reopen: "Reabrir",
        resolve: "Resolver",
        syncingComments: "Sincronizando comentarios",
        unknownAuthor: "Desconocido",
        writeComment: "Escribe un comentario",
      },
    },

    usernameFieldPath: "name",
    access: accessPolicy.plugins["comments-plugin"],
  }),

  schedulePublicationPlugin({
    collections: ["page", "posts", "globalBlock"],
    globals: ["site-settings"],
    schedulePublish: {
      timeIntervals: 60,
    },
    secret: process.env.CRON_SECRET,
    access: accessPolicy.plugins["scheduled-publish"],
  }),

  translatorPlugin({
    collections: [
      PageCollection,
      Posts,
      Categories,
      Authors,
      Testimonials,
      Header,
      Footer,
      GlobalBlock,
    ].map((col) =>
      JSON.parse(JSON.stringify(col, (_, v) => (typeof v === "function" ? undefined : v)))
    ),
    access: translatorAccess,
    runner: createSyncRunner(),
    modules: [documentTranslation({ access: documentTranslationAccess })],
    components: [translateDocumentControl(), bulkTranslationDashboard()],
    translationProvider: createTranslationProvider({
      askModel: askTranslationModel,
      systemPrompt: ({ defaultPrompt }) =>
        `${defaultPrompt}\nUse formal language. Keep brand names unchanged.`,
    }),
  }),

  abTestingPlugin({
    collections: {
      page: {
        generatePath: ({ doc: docProp, locale }) => {
          const doc = docProp as unknown as Page;

          const breadcrumbs = doc.breadcrumbs ?? [];
          const lastUrl = breadcrumbs.at(-1)?.url ?? "";
          const restPath = !lastUrl || lastUrl === "/home" ? "" : lastUrl;

          const resolvedLocale = locale ?? I18N_CONFIG.defaultLocale;
          return shouldIncludeLocalePrefix(resolvedLocale)
            ? `/${resolvedLocale}${restPath}`
            : restPath || "/";
        },
        generateVariantData: ({ variantDoc, locale }) =>
          buildVariantData(variantDoc as unknown as Page & { _abPassPercentage?: number }, locale),
      },
    },
    debug: isDev(),
    storage: abAdapter,
    access: accessPolicy.plugins.ab,
  }),

  analyticsPlugin({
    access: accessPolicy.plugins.analytics,
    ga4: {
      measurementId: process.env.GA4_MEASUREMENT_ID ?? "",
      propertyId: process.env.GA4_PROPERTY_ID ?? "",
      serviceAccount: {
        clientEmail: process.env.GA4_CLIENT_EMAIL ?? "",
        privateKey: (process.env.GA4_PRIVATE_KEY ?? "").replace(/\\n/gu, "\n"),
      },
    },
    leadActions: {
      types: ["cta_click", "newsletter_signup"],
    },
    ab: {
      experimentsCollectionSlug: "ab-experiments",
    },
    pages: {
      collections: ["page", "posts"],
      syntheticRefs: ["__home", "__blog-index", "__search"],
      resolvePagePath: resolveAnalyticsPagePath,
    },
  }),

  workflowsPlugin({
    adminGroup: ADMIN_GROUPS.editorial,
    workflows: [editorialReview],
    access: accessPolicy.plugins.workflows,
  }),

  visualEditingPlugin({
    access: accessPolicy.plugins["visual-editing"],
    adminBasePath: "/admin",
    enrichment: "explicit",
    inlineEditing: true,
    instantPreview: true,
    rowVisibilityField: HIDDEN_FIELD_NAME,
    skipCollections: [
      "users",
      "media",
      "authors",
      "document-embeddings",
      "redirects",
      "presets",
      "comments",
      "comment-reads",
      "ab-experiments",
      "workflow-instances",
      "workflow-events",
      "payload-mcp-api-keys",
      "seo-keyphrases",
    ],
    skipGlobals: ["site-settings"],
  }),

  auditLogPlugin({
    access: accessPolicy.plugins["audit-log"],
    adminGroup: ADMIN_GROUPS.teamAndAccess,
  }),

  mcpPluginConfig,

  runAfter(
    mcpPluginConfig,
    contentAgentPlugin({
      access: canUseContentAgent,
      apiKey: process.env.ANTHROPIC_API_KEY,
      disabled: !process.env.MCP_API_KEY,
      mcpApiKey: process.env.MCP_API_KEY ?? "",
      // On a preview serverURL is the production domain.
      imageInput: !isPreview,
      mcpUrl: isPreview ? `https://${process.env.VERCEL_URL}/api/mcp` : undefined,
      memoryDatabaseUrl: process.env.DATABASE_URL,
      provider: "anthropic",
      schemaPromptMode: "auto",
    })
  ),

  orderNavGroups,
];
