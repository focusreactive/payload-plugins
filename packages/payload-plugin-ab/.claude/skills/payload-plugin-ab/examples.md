# Examples

## Full Example — payloadGlobalAdapter

Configuration with all main options using the Payload Global storage adapter.

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const abAdapter = payloadGlobalAdapter({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "",
  globalSlug: "_abManifest",
});

export default buildConfig({
  plugins: [
    abTestingPlugin({
      enabled: true,
      debug: false,
      storage: abAdapter,
      access: accessPolicy.plugins.ab, // from src/access.policy.ts, see the package README
      collections: {
        pages: {
          slugField: "slug",
          generatePath: ({ doc, locale }) => {
            const slug = doc.slug as string | undefined;
            if (!slug) return null;
            return locale ? `/${locale}/${slug}` : `/${slug}`;
          },
        },
        posts: {
          generatePath: ({ doc, locale }) => {
            const slug = doc.slug as string | undefined;
            if (!slug) return null;
            return locale ? `/${locale}/blog/${slug}` : `/blog/${slug}`;
          },
        },
      },
    }),
  ],
});
```

---

## Full Example — vercelGlobalAdapter

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { vercelGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/vercel-global";

const abAdapter = vercelGlobalAdapter({
  configID: process.env.GLOBAL_CONFIG_ID!,
  configURL: process.env.GLOBAL_CONFIG!,
  vercelRestAPIAccessToken: process.env.VERCEL_REST_API_ACCESS_TOKEN!,
  teamID: process.env.VERCEL_TEAM_ID,
  manifestKey: "ab-testing",
});

export default buildConfig({
  plugins: [
    abTestingPlugin({
      storage: abAdapter,
      access: accessPolicy.plugins.ab, // from src/access.policy.ts, see the package README
      collections: {
        pages: {
          generatePath: ({ doc, locale }) => {
            const slug = doc.slug as string | undefined;
            if (!slug) return null;
            return locale ? `/${locale}/${slug}` : `/${slug}`;
          },
        },
      },
    }),
  ],
});
```

---

## Next.js Middleware — Full Setup

```ts
// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createResolveAbRewrite } from "@focus-reactive/payload-plugin-ab/middleware";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const storage = payloadGlobalAdapter<{ bucket: string; rewritePath: string; passPercentage: number }>({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "",
});

const resolveAbRewrite = createResolveAbRewrite({
  storage,
  getBucket: (v) => v.bucket,
  getRewritePath: (v) => v.rewritePath,
  getPassPercentage: (v) => v.passPercentage,
});

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip non-page paths
  if (pathname.startsWith("/api") || pathname.startsWith("/_next")) {
    return NextResponse.next();
  }

  const result = await resolveAbRewrite(request, pathname, pathname, pathname);
  return result ?? NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|api|favicon.ico|.*\\..*).*)"],
};
```

---

## Analytics — ExperimentTracker

Mount `<ExperimentTracker>` on each variant-served page. It stamps three GA4
event-scoped custom dimensions on every subsequent event in that session:
`fr_ab_experiment`, `fr_ab_variant`, and `fr_ab_visitor_id`. No provider or
adapter setup is required.

```tsx
// app/[slug]/page.tsx
import { ExperimentTracker } from "@focus-reactive/payload-plugin-ab/analytics/client";
import { resolveAbCookieNames } from "@focus-reactive/payload-plugin-ab/middleware";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const page = await findPage((await params).slug, { depth: 1 }); // your own query
  // On a variant, the path of its original: the cookies are named after it
  const original = typeof page._abVariantOf === "object" && page._abVariantOf ? page._abVariantOf : page;
  const experimentId = `/${original.slug}`;
  const { variantCookieName, visitorCookieName } = resolveAbCookieNames(
    undefined,
    experimentId
  );
  return (
    <main>
      <h1>Page content</h1>
      <ExperimentTracker
        experimentId={experimentId}
        variantCookieName={variantCookieName}
        visitorCookieName={visitorCookieName}
      />
    </main>
  );
}
```

Register the three dimensions (`fr_ab_experiment`, `fr_ab_variant`,
`fr_ab_visitor_id`) as event-scoped custom dimensions in your GA4 property.
The `@focus-reactive/payload-plugin-analytics` A/B tab then reads them to
compute exposure, conversion-rate, lift, significance, and SRM.

---

## Multi-tenant Setup

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const abAdapter = payloadGlobalAdapter({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "",
});

export default buildConfig({
  plugins: [
    abTestingPlugin({
      storage: abAdapter,
      access: accessPolicy.plugins.ab, // from src/access.policy.ts, see the package README
      collections: {
        pages: {
          tenantField: "tenant",
          generatePath: ({ doc, locale }) => {
            const tenantId = doc.tenant == null ? undefined : String(doc.tenant); // depth 0: the id
            const slug = doc.slug as string | undefined;
            if (!tenantId || !slug) return null;
            return locale
              ? `/${tenantId}/${locale}/${slug}`
              : `/${tenantId}/${slug}`;
          },
        },
      },
    }),
  ],
});
```

---

## Custom Variant Data Shape

```ts
// Define custom variant data type
interface MyVariantData {
  bucket: string;
  rewritePath: string;
  passPercentage: number;
  pageTitle: string;  // extra field for analytics labeling
}

abTestingPlugin({
  storage: abAdapter,
  access: accessPolicy.plugins.ab,
  collections: {
    pages: {
      generatePath: ({ doc }) => {
        const slug = doc.slug as string | undefined;
        return slug ? `/${slug}` : null;
      },
      generateVariantData: ({ variantDoc }) => ({
        bucket: variantDoc.slug as string,
        rewritePath: `/${variantDoc.slug}`,
        passPercentage: variantDoc._abPassPercentage as number,
        pageTitle: variantDoc.title as string,
      }),
    },
  },
});
```
