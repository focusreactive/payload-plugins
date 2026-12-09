import path from "node:path";

import { withPayload } from "@payloadcms/next/withPayload";
import createNextIntlPlugin from "next-intl/plugin";

const __dirname = import.meta.dirname;

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30;

// The Website contour has no database, so everything that needs Payload answers 404 there.
const CMS_ONLY_ROUTES = [
  "/admin",
  "/api",
  "/next/preview",
  "/next/exit-preview",
  "/preview",
  "/:locale/preview",
];
const isWebsite = process.env.APP_CONTOUR === "website";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Website contour runs next to the CMS from the same directory, so it needs build output of its own.
  ...(process.env.NEXT_DIST_DIR && { distDir: process.env.NEXT_DIST_DIR }),
  turbopack: {
    root: path.resolve(__dirname, "../.."),
  },
  // Your Next.js config here
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      ".cjs": [".cts", ".cjs"],
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
    };

    return webpackConfig;
  },
  ...(isWebsite && {
    rewrites: async () => ({
      beforeFiles: [
        ...CMS_ONLY_ROUTES.flatMap((source) => [
          { destination: "/closed", source },
          { destination: "/closed", source: `${source}/:path*` },
        ]),
        // Every server action of the app starts Payload, and the public site calls none.
        ...["/", "/:path*"].map((source) => ({
          destination: "/closed",
          has: [{ key: "next-action", type: "header" }],
          source,
        })),
      ],
    }),
  }),
  reactCompiler: true,
  transpilePackages: ["@yoast/search-metadata-previews", "@yoast/components"],
  experimental: {
    inlineCss: true,
    // Vercel restores .next/cache between deploys; a reused Turbopack cache shipped a stale styles.css build.
    turbopackFileSystemCacheForBuild: false,
  },
  images: {
    localPatterns: [{ pathname: "**", search: "" }, { pathname: "/api/media/**" }],
    minimumCacheTTL: THIRTY_DAYS_IN_SECONDS,
    qualities: [75, 85],
    remotePatterns: [{ hostname: "*.public.blob.vercel-storage.com", protocol: "https" }],
  },
};

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

export default withNextIntl(withPayload(nextConfig, { devBundleServerPackages: false }));
