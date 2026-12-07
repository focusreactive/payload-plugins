# AI integration prompt for @focus-reactive/payload-plugin-analytics

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add an analytics dashboard to my Payload CMS v3 + Next.js project using
@focus-reactive/payload-plugin-analytics. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may see each part of the dashboard.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, also not in `resolvePagePath` or in a custom block's `fetch`.

## How it works

The plugin has a server half and a client half:

- Server: analyticsPlugin() in payload.config.ts adds an admin view at /admin/analytics and endpoints
  under /api/analytics/*. The endpoints read reports from the GA4 Data API with a Google service
  account. Nothing is stored in the database; GA4 is the source of truth.
- Client: <AnalyticsProvider provider={ga4Provider({ measurementId })}> wraps the front end.
  It loads gtag.js, tracks page_view on first load and on every route change, and fires engagement
  and "lead_action" conversion events. It sends only campaign parameters (utm_*, gclid, ...) of a
  page's query string to GA4.

It declares three capabilities that the project grants in its access policy:
- `viewAnalytics`: the dashboard, its overview and lead-action reports, journeys and custom blocks.
- `viewSessions`: the Sessions tab, with each visitor's session and its events.
- `viewAbResults`: the A/B tab. The user also needs read rights on an experiment in `ab-experiments`.
Page reports cover only the pages the user may read, and page titles come from those pages only.

## Prerequisites (GA4)

1. A GA4 property: note its Measurement ID (G-XXXXXXX) and numeric Property ID.
2. A Google Cloud service account with the Google Analytics Data API enabled. Create a JSON key
   and grant the service account "Viewer" on the GA4 property (Admin → Property Access Management).
3. In GA4 → Admin → Custom definitions, register the EVENT-SCOPED custom dimensions and the
   custom metric the plugin reads (see "Register custom dimensions and the conversion event"
   in the README for the full table). At minimum:
   - Custom dimensions (scope = Event): `fr_session_id`, `fr_session_start`, `fr_event_seq`,
     `fr_lead_type`, and, if you use the A/B tab, `fr_ab_experiment`, `fr_ab_variant`,
     `fr_ab_visitor_id`.
   - Custom metric (scope = Event): `fr_elapsed_ms`.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-analytics @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may open the analytics dashboard?", "Which roles may see individual visitor
sessions?" and "Which roles may see A/B test results?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, `anyone`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add this entry for this plugin:

plugins: {
  analytics: {
    viewAnalytics: <the gate from my first answer>,
    viewSessions: <the gate from my second answer>,
    viewAbResults: <the gate from my third answer>,
  },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { analyticsPlugin } from '@focus-reactive/payload-plugin-analytics'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      analyticsPlugin({
        access: accessPolicy.plugins.analytics,
        ga4: {
          measurementId: process.env.GA4_MEASUREMENT_ID!,         // G-XXXXXXX
          propertyId: process.env.GA4_PROPERTY_ID!,               // numeric
          serviceAccount: {
            clientEmail: process.env.GA4_CLIENT_EMAIL!,
            // Env vars escape newlines: un-escape them.
            privateKey: (process.env.GA4_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
          },
        },
        leadActions: {
          types: ['phone_click', 'email_click', 'form_submit'],   // lead types you fire
        },
      }),
    ],
  })
)

The admin dashboard, header link and endpoints are added automatically.

## Step 5: wrap the front end with the provider (Client Component)

// app/providers.tsx
'use client'
import { AnalyticsProvider, ga4Provider } from '@focus-reactive/payload-plugin-analytics/client'

export function Analytics({ measurementId, children }) {
  return <AnalyticsProvider provider={ga4Provider({ measurementId })}>{children}</AnalyticsProvider>
}

// app/layout.tsx (Server Component)
import { Analytics } from './providers'
export default function RootLayout({ children }) {
  return (
    <html><body>
      <Analytics measurementId={process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID!}>{children}</Analytics>
    </body></html>
  )
}

Fire conversion events where they happen:

import { TrackLeadAction } from '@focus-reactive/payload-plugin-analytics/client'

<TrackLeadAction on="click" type="phone_click">
  <a href="tel:+1234567890">Call us</a>
</TrackLeadAction>

## Step 6: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous report, expect 401:
   curl -i -X POST http://localhost:3000/api/analytics/kpis -H 'Content-Type: application/json' -d '{"dateRange":{"preset":"last-7d"}}'
2. The same request with the session cookie of a user whose role may not open the dashboard, expect 403.
3. POST /api/analytics/sessions with the same body and the session cookie of a user without
   viewSessions, expect 403.
4. POST /api/analytics/ab/kpis with the same body and the session cookie of a user without
   viewAbResults, expect 403.
5. Open /admin/analytics as a user without viewAnalytics: expect a 404 page and no chart icon in the header.

Then open /admin/analytics as a user with viewAnalytics and check that the reports load.

## Important notes

- ga4.measurementId must look like G-XXXXXXX and ga4.propertyId is required; otherwise the plugin
  logs a warning and stays off.
- The service account private key must be a real multi-line PEM at runtime. When stored in an env
  var, un-escape "\n" as shown above.
- The dashboard reads GA4 directly. New events take a few minutes to appear.
- The Lead Actions tab only works if "fr_lead_type" is registered as a custom dimension in GA4.
- AnalyticsProvider must be a client component boundary (it renders gtag scripts). Mount it once,
  as high as possible: nesting it fires duplicate page_view events (a dev warning is logged).
```
