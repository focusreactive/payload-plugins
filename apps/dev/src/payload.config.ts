import path from "node:path";
import { fileURLToPath } from "node:url";

import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { adminKitPlugin } from "@focus-reactive/payload-plugin-admin-kit";
import { commentsPlugin } from "@focus-reactive/payload-plugin-comments";
import { presetsPlugin } from "@focus-reactive/payload-plugin-presets";
import { schedulePublicationPlugin } from "@focus-reactive/payload-plugin-scheduling";
import {
  translatorPlugin,
  translateDocumentControl,
  bulkTranslationDashboard,
  translationStatusColumn,
  withAutoTranslate,
} from "@focus-reactive/payload-plugin-translator";
import { auditLogPlugin } from "@focus-reactive/payload-plugin-audit-log";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { analyticsPlugin } from "@focus-reactive/payload-plugin-analytics";
import { seoPlugin } from "@focus-reactive/payload-plugin-seo";
import { workflowsPlugin } from "@focus-reactive/payload-plugin-workflows";
import { workflowMcpTools } from "@focus-reactive/payload-plugin-workflows/agent";
import { mcpPlugin } from "@payloadcms/plugin-mcp";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { buildConfig } from "payload";
import sharp from "sharp";

import {
  accessPolicy,
  documentTranslationAccess,
  savedViewSharing,
  translatorAccess,
} from "./access.policy";
import { adminKitOptions } from "./adminKit";
import { Articles } from "./collections/Articles";
import { BlocksLab } from "./collections/BlocksLab";
import { Media } from "./collections/Media";
import { Members } from "./collections/Members";
import { Pages } from "./collections/Pages";
import { richTextBlocks } from "./blocks/RichTextBlocks";
import { Playground } from "./collections/Playground";
import { Users } from "./collections/Users";
import { Footer } from "./globals/Footer";
import { Header } from "./globals/Header";
import { editorialReview, notifyAuthor } from "./workflows/editorialReview";
import { abAdapter } from "./lib/ab-testing/dbAdapter";
import { resolveDbAdapter } from "./lib/database/resolveAdapter";
import { loggingLifecycle } from "./lib/translator/lifecycleLogging";
import {
  resolveTranslationProvider,
  resolveTranslatorModules,
  resolveTranslatorRunner,
} from "./lib/translator/devToggles";

const baseDir = path.dirname(fileURLToPath(import.meta.url));

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    admin: {
      components: {
        providers: ["/lib/seo/SeoExtractorRegistrar"],
      },
      importMap: {
        baseDir,
      },
      livePreview: {
        breakpoints: [
          { height: 667, label: "Mobile", name: "mobile", width: 375 },
          { height: 900, label: "Desktop", name: "desktop", width: 1280 },
        ],
      },
      user: Users.slug,
    },
    collections: [Users, Media, Pages, Articles, Playground, Members, BlocksLab],
    db: resolveDbAdapter(),
    jobs: {
      deleteJobOnComplete: false,
      ...(process.env.EXCLUSIVE_QUEUE === "1" ? { enableConcurrencyControl: true } : {}),
    },
    editor: lexicalEditor(),
    globals: [Header, Footer],
    queryPresets: { access: {}, constraints: {}, filterConstraints: savedViewSharing },
    localization: {
      defaultLocale: "en",
      fallback: true,
      locales: [
        { code: "en", label: "English" },
        { code: "de", label: "Deutsch" },
        { code: "fr", label: "Français" },
        { code: "es", label: "Español" },
      ],
    },
    plugins: [
      abTestingPlugin({
        collections: {
          pages: {
            generatePath: ({ doc }) => {
              const slug = doc.slug as string | undefined;
              if (!slug) {
                return null;
              }
              return `/${slug}`;
            },
          },
        },
        storage: abAdapter,
        access: accessPolicy.plugins.ab,
      }),
      presetsPlugin({ access: accessPolicy.plugins["presets-plugin"] }),
      schedulePublicationPlugin({
        collections: ["pages", "users", "playground"],
        secret: process.env.CRON_SECRET,
        access: accessPolicy.plugins["scheduled-publish"],
      }),
      commentsPlugin({
        collections: [
          {
            slug: "pages",
            titleField: "title",
          },
        ],
        usernameFieldPath: "title",
        access: accessPolicy.plugins["comments-plugin"],
      }),
      translatorPlugin({
        collections: [
          Pages,
          BlocksLab,
          withAutoTranslate(Articles, { targets: ["de", "fr", "es"], debounceMs: 2000 }),
          withAutoTranslate(Playground, { targets: ["de", "fr", "es"], debounceMs: 2000 }),
        ],
        globals: [
          withAutoTranslate(Header, { targets: ["de", "fr", "es"], debounceMs: 2000 }),
          Footer,
        ],
        access: translatorAccess,
        runner: resolveTranslatorRunner(),
        translationProvider: resolveTranslationProvider(),
        ...resolveTranslatorModules(documentTranslationAccess),
        components: [
          translateDocumentControl(),
          bulkTranslationDashboard(),
          translationStatusColumn(),
        ],
        lifecycle: loggingLifecycle,
        embeds: richTextBlocks,
      }),
      analyticsPlugin({
        ga4: {
          measurementId: process.env.GA4_MEASUREMENT_ID ?? "",
          propertyId: process.env.GA4_PROPERTY_ID ?? "",
          serviceAccount: {
            clientEmail: process.env.GA4_CLIENT_EMAIL ?? "",
            privateKey: (process.env.GA4_PRIVATE_KEY ?? "").replace(/\\n/gu, "\n"),
          },
        },
        leadActions: {
          types: [
            "phone_click",
            "email_click",
            "directions_click",
            "whatsapp_click",
            "telegram_click",
            "website_click",
            "booking_click",
            "form_submit",
            "cta_pricing_click",
            "hero_cta_click",
          ],
          adminRegistry: "@/lead-actions-admin#default",
        },
        ab: {
          variantFields: { name: "title" },
        },
        pages: {
          collections: ["pages"],
          syntheticRefs: ["__home"],
          resolvePagePath: async (ref, req) => {
            if (ref === "__home") return "/";

            const [collection, id] = ref.split(":");
            if (collection !== "pages" || !id) return "";

            const doc = await req.payload
              .findByID({ collection: "pages", id, depth: 0, overrideAccess: false, req })
              .catch(() => null);
            const slug = (doc as { slug?: string } | null)?.slug;

            return slug ? `/${slug}` : "";
          },
        },
        mocks: true,
        access: accessPolicy.plugins.analytics,
      }),
      seoPlugin({
        collections: [
          {
            slug: "pages",
            fields: {
              seoTitle: "seoTitle",
              metaDescription: "metaDescription",
              slug: "slug",
            },
            extractContentPath: "@/lib/seo/extractPageContent#default",
          },
        ],
        site: {
          name: "Dev Site",
          baseUrl: process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4040",
        },
        supportedLocales: ["en", "de", "fr", "es"],
        keyphraseIndex: false,
        generation: { apiKey: process.env.OPENAI_API_KEY },
        access: accessPolicy.plugins.seo,
      }),
      workflowsPlugin({
        workflows: [editorialReview],
        effects: { "notify-author": notifyAuthor },
        access: accessPolicy.plugins.workflows,
      }),
      // MCP at /api/mcp: an API key (MCP > API Keys) acts as its user; the workflow tools can be
      // switched off per key.
      mcpPlugin({
        collections: { pages: { enabled: { find: true } } },
        mcp: { tools: workflowMcpTools() },
      }),
      auditLogPlugin({ access: accessPolicy.plugins["audit-log"] }),
      adminKitPlugin({ ...adminKitOptions, access: accessPolicy.plugins["admin-kit"] }),
    ],
    secret: process.env.PAYLOAD_SECRET || "",
    serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4040",
    sharp,
    typescript: {
      outputFile: path.resolve(baseDir, "payload-types.ts"),
      declare: false,
    },
  })
);
