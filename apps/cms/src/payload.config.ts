import path from "node:path";
import { fileURLToPath } from "node:url";

import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { en } from "@payloadcms/translations/languages/en";
import { es } from "@payloadcms/translations/languages/es";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { buildConfig } from "payload";
import sharp from "sharp";

import { Authors } from "@/collections/Authors";
import { Categories } from "@/collections/Categories";
import { DocumentEmbeddings } from "@/collections/DocumentEmbeddings";
import { Footer } from "@/collections/Footer/config";
import { GlobalBlock } from "@/collections/GlobalBlock/config";
import { Header } from "@/collections/Header/config";
import { Media } from "@/collections/Media";
import { Page } from "@/collections/Page/Page";
import { Posts } from "@/collections/Posts";
import { Testimonials } from "@/collections/Testimonials";
import { Users } from "@/collections/Users";
import { I18N_CONFIG } from "@/lib/config/i18n";
import { MAX_UPLOAD_BYTES } from "@/lib/constants/uploadLimits";
import { createDatabaseAdapter } from "@/lib/database";
import { SiteSettings } from "@/globals/SiteSettings/config";
import { plugins } from "@/lib/plugins";
import { SITE_ICON_PATH } from "@/lib/constants/siteIcon";
import { getServerSideURL } from "@/lib/utils/getURL";
import { secretFromDatabase } from "@/lib/utils/secretFromDatabase";

import { accessPolicy } from "./access.policy";

const baseDir = path.dirname(fileURLToPath(import.meta.url));

const serverURL = new URL(getServerSideURL()).origin;
const deploymentOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
  .filter(Boolean)
  .map((host) => `https://${host}`);
const trustedOrigins = [
  ...(process.env.CSRF_TRUSTED_ORIGINS ?? "").split(","),
  ...deploymentOrigins,
]
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => new URL(origin).origin);

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    admin: {
      components: {
        afterLogin: ["/components/admin/SSOButtons"],
        graphics: {
          Icon: "/components/admin/Icon",
          Logo: "/components/admin/Logo",
        },
        providers: ["/lib/context/BeforeOpenDrawerWrapper", "/lib/context/SeoExtractorRegistrar"],
      },
      importMap: {
        baseDir,
      },
      meta: {
        icons: [{ rel: "icon", url: SITE_ICON_PATH }],
      },
      livePreview: {
        breakpoints: [
          {
            height: 667,
            label: "Mobile",
            name: "mobile",
            width: 375,
          },
          {
            height: 1024,
            label: "Tablet",
            name: "tablet",
            width: 768,
          },
          {
            height: 900,
            label: "Desktop",
            name: "desktop",
            width: 1440,
          },
        ],
      },
      user: Users.slug,
    },
    collections: [
      Users,
      Media,
      Page,
      Categories,
      Authors,
      Posts,
      Testimonials,
      Header,
      Footer,
      GlobalBlock,
      DocumentEmbeddings,
    ],
    db: createDatabaseAdapter({
      connectionString: process.env.DATABASE_URL,
    }),
    editor: lexicalEditor(),
    globals: [SiteSettings],
    graphQL: {
      disable: true,
    },
    i18n: {
      fallbackLanguage: "en",
      supportedLanguages: { en, es },
      translations: {
        en: {
          sso: {
            dividerLabel: "SSO",
            notConnected: "Sign-in with {{provider}} is not connected yet.",
            signInWith: "Sign in with {{provider}}",
          },
          // Payload's own list-length errors read "This field requires at least 1 Rows."
          validation: {
            requiresAtLeast: "Add at least {{count}} item(s) here.",
            requiresNoMoreThan: "Keep this to {{count}} item(s) or fewer.",
          },
        },
        es: {
          sso: {
            dividerLabel: "SSO",
            notConnected: "El inicio de sesión con {{provider}} aún no está conectado.",
            signInWith: "Iniciar sesión con {{provider}}",
          },
          validation: {
            requiresAtLeast: "Añade al menos {{count}} elemento(s) aquí.",
            requiresNoMoreThan: "Deja como máximo {{count}} elemento(s).",
          },
        },
      },
    },
    localization: {
      defaultLocale: I18N_CONFIG.defaultLocale,
      fallback: true,
      locales: I18N_CONFIG.locales,
    },
    plugins,
    csrf: [serverURL, ...trustedOrigins],
    secret: process.env.PAYLOAD_SECRET || secretFromDatabase(process.env.DATABASE_URL),
    serverURL,
    sharp,
    upload: {
      limits: {
        fileSize: MAX_UPLOAD_BYTES,
      },
      // Multipart framing sits on top of the file bytes.
      requestSizeLimit: MAX_UPLOAD_BYTES + 1024 * 1024,
      uploadTimeout: 0,
    },
    typescript: {
      outputFile: path.resolve(baseDir, "payload-types.ts"),
      declare: false,
    },
  })
);
