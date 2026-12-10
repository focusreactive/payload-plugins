import path from "node:path";

import { withPayload } from "@payloadcms/next/withPayload";
import createNextIntlPlugin from "next-intl/plugin";

const __dirname = import.meta.dirname;

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30;

/** @type {import('next').NextConfig} */
const nextConfig = {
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
  reactCompiler: true,
  // Block on metadata for every user agent so title, description and OG tags are in <head> of the first HTML (SEO audits, crawlers, link previews).
  htmlLimitedBots: /.*/u,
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
